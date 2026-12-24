package com.studyhub.social;

import com.studyhub.auth.JwtTokenService.AuthenticatedUser;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/social")
public class SocialController {

    private final SocialService socialService;

    public SocialController(SocialService socialService) {
        this.socialService = socialService;
    }

    public record SendRequestBody(UUID targetUserId) {}
    public record RespondRequestBody(boolean accept) {}
    public record SendMessageBody(String body) {}

    @GetMapping("/search")
    public List<SocialService.UserSearchDto> search(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(name = "q", defaultValue = "") String query
    ) {
        return socialService.searchUsers(principal.userId(), query);
    }

    @GetMapping("/friends")
    public List<SocialService.FriendDto> friends(
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return socialService.listFriends(principal.userId());
    }

    @GetMapping("/requests")
    public SocialService.RequestsBundleDto requests(
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return socialService.listRequests(principal.userId());
    }

    @PostMapping("/requests")
    public SocialService.FriendRequestDto sendRequest(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody SendRequestBody body
    ) {
        return socialService.sendRequest(principal.userId(), body.targetUserId());
    }

    @PostMapping("/requests/{requestId}/respond")
    public SocialService.FriendRequestDto respond(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID requestId,
            @RequestBody RespondRequestBody body
    ) {
        return socialService.respondToRequest(principal.userId(), requestId, body.accept());
    }

    @DeleteMapping("/friends/{friendId}")
    public void removeFriend(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID friendId
    ) {
        socialService.removeFriend(principal.userId(), friendId);
    }

    @GetMapping("/messages/{friendId}")
    public List<SocialService.DirectMessageDto> messages(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID friendId
    ) {
        return socialService.getMessages(principal.userId(), friendId);
    }

    @PostMapping("/messages/{friendId}")
    public SocialService.DirectMessageDto sendMessage(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID friendId,
            @RequestBody SendMessageBody body
    ) {
        return socialService.sendMessage(principal.userId(), friendId, body.body());
    }

    @GetMapping("/unread")
    public SocialService.UnreadSummaryDto unread(
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return socialService.getUnreadSummary(principal.userId());
    }
}
