package com.studyhub.config;

import com.studyhub.auth.JwtTokenService;
import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import io.jsonwebtoken.JwtException;
import java.security.Principal;
import java.util.Arrays;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtTokenService jwtTokenService;
    private final String[] allowedOrigins;

    public WebSocketConfig(
            JwtTokenService jwtTokenService,
            @Value("${app.allowed-origins:http://localhost,http://localhost:*,https://localhost,https://localhost:*,http://127.0.0.1:*,capacitor://localhost,ionic://localhost}") String allowedOriginsCsv
    ) {
        this.jwtTokenService = jwtTokenService;
        this.allowedOrigins = Arrays.stream(allowedOriginsCsv.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toArray(String[]::new);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic", "/queue");
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws/world")
                .setAllowedOriginPatterns(allowedOrigins);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor =
                        MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {
                    String authHeader = accessor.getFirstNativeHeader("Authorization");
                    if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                        throw new IllegalArgumentException("Missing Bearer token on STOMP CONNECT");
                    }
                    try {
                        AuthenticatedUser user = jwtTokenService.parseAndVerify(authHeader.substring(7));
                        Principal principal = new UsernamePasswordAuthenticationToken(
                                user.userId().toString(), null, java.util.Collections.emptyList());
                        accessor.setUser(principal);
                    } catch (JwtException | IllegalArgumentException ex) {
                        throw new IllegalArgumentException("Invalid JWT on STOMP CONNECT", ex);
                    }
                } else if (accessor != null && StompCommand.SEND.equals(accessor.getCommand())) {
                    if (accessor.getUser() == null) {
                        throw new IllegalArgumentException("Unauthenticated STOMP SEND");
                    }
                } else if (accessor != null && StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
                    Principal principal = accessor.getUser();
                    if (principal == null) {
                        throw new IllegalArgumentException("Unauthenticated STOMP SUBSCRIBE");
                    }
                    String dest = accessor.getDestination();
                    if (dest != null && dest.startsWith("/topic/user.")
                            && (dest.endsWith(".social") || dest.endsWith(".rtc"))) {
                        String suffix = dest.endsWith(".social") ? ".social" : ".rtc";
                        String requestedUserId = dest.substring("/topic/user.".length(), dest.length() - suffix.length());
                        if (!principal.getName().equals(requestedUserId)) {
                            throw new IllegalArgumentException("Forbidden subscription to another user's private channel");
                        }
                    }
                }
                return message;
            }
        });
    }
}
