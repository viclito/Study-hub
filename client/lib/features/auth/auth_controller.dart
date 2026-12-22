import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:studyhub_client/core/config/app_config.dart';
import 'package:studyhub_client/core/network/api_client.dart';
import 'package:studyhub_client/core/network/world_socket_client.dart';
import 'package:studyhub_client/features/auth/auth_models.dart';
import 'package:url_launcher/url_launcher.dart';

final apiClientProvider = Provider<ApiClient>((ref) => ApiClient());
final worldSocketProvider = Provider<WorldSocketClient>((ref) {
  final client = WorldSocketClient();
  ref.onDispose(client.disconnect);
  return client;
});

final authControllerProvider =
    StateNotifierProvider<AuthController, AsyncValue<AuthSession?>>((ref) {
  return AuthController(
    apiClient: ref.read(apiClientProvider),
    socketClient: ref.read(worldSocketProvider),
  );
});

class AuthController extends StateNotifier<AsyncValue<AuthSession?>> {
  AuthController({
    required ApiClient apiClient,
    required WorldSocketClient socketClient,
  })  : _api = apiClient,
        _socket = socketClient,
        super(const AsyncValue.data(null));

  static const _tokenKey = 'studyhub_jwt';
  final ApiClient _api;
  final WorldSocketClient _socket;
  final FlutterSecureStorage _storage = const FlutterSecureStorage();

  Future<void> restoreSession() async {
    try {
      final token = await _storage.read(key: _tokenKey);
      if (token == null || token.isEmpty) return;
      _api.setAuthToken(token);
      final res = await _api.dio.get<Map<String, dynamic>>('/api/auth/me');
      final user = UserSummary.fromJson(res.data!);
      _socket.connect(token);
      state = AsyncValue.data(AuthSession(accessToken: token, user: user));
    } catch (_) {
      _api.setAuthToken(null);
      await _storage.delete(key: _tokenKey);
      state = const AsyncValue.data(null);
    }
  }

  Future<void> signInWithGoogle() async {
    state = const AsyncValue.loading();
    try {
      final session = (!kIsWeb && (Platform.isWindows || Platform.isLinux || Platform.isMacOS))
          ? await _desktopLoopbackGoogleSignIn()
          : await _mobileOrWebGoogleSignIn();
      await _storage.write(key: _tokenKey, value: session.accessToken);
      _api.setAuthToken(session.accessToken);
      _socket.connect(session.accessToken);
      state = AsyncValue.data(session);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  /// Lets a learner explore the 2D StudyHub space offline if the backend isn't running yet.
  void enterLocalPreview({String displayName = 'Guest Learner'}) {
    state = AsyncValue.data(
      AuthSession(
        accessToken: '',
        isOfflinePreview: true,
        user: UserSummary(
          id: 'local-preview',
          email: 'guest@studyhub.local',
          displayName: displayName,
        ),
      ),
    );
  }

  Future<void> signOut() async {
    _socket.disconnect();
    _api.setAuthToken(null);
    await _storage.delete(key: _tokenKey);
    state = const AsyncValue.data(null);
  }

  Future<AuthSession> _mobileOrWebGoogleSignIn() async {
    final googleSignIn = GoogleSignIn(
      clientId: kIsWeb ? AppConfig.googleClientId : null,
      scopes: const ['openid', 'email', 'profile'],
    );
    final account = await googleSignIn.signIn();
    if (account == null) {
      throw StateError('Google sign-in was cancelled.');
    }
    final auth = await account.authentication;
    final idToken = auth.idToken;
    if (idToken == null || idToken.isEmpty) {
      throw StateError('Missing Google ID token.');
    }
    final res = await _api.dio.post<Map<String, dynamic>>(
      '/api/auth/google/token',
      data: {'idToken': idToken},
    );
    return AuthSession(
      accessToken: res.data!['accessToken'] as String,
      user: UserSummary.fromJson(res.data!['user'] as Map<String, dynamic>),
    );
  }

  Future<AuthSession> _desktopLoopbackGoogleSignIn() async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    final redirectUri = 'http://127.0.0.1:${server.port}/callback';
    final verifier = _randomUrlSafe(64);
    final challenge = base64UrlEncode(sha256.convert(utf8.encode(verifier)).bytes)
        .replaceAll('=', '');

    final authUri = Uri.https('accounts.google.com', '/o/oauth2/v2/auth', {
      'client_id': AppConfig.googleClientId,
      'redirect_uri': redirectUri,
      'response_type': 'code',
      'scope': 'openid email profile',
      'code_challenge': challenge,
      'code_challenge_method': 'S256',
    });

    if (!await launchUrl(authUri, mode: LaunchMode.externalApplication)) {
      await server.close();
      throw StateError('Could not launch browser for Google OAuth2.');
    }

    try {
      final request = await server.first.timeout(const Duration(minutes: 3));
      final code = request.uri.queryParameters['code'];
      request.response
        ..statusCode = 200
        ..headers.contentType = ContentType.html
        ..write('<html><body style="font-family:sans-serif;background:#FAF6F0;color:#2C302E;padding:40px">'
            '<h2>Signed in to StudyHub</h2><p>You can close this tab and return to the app.</p>'
            '</body></html>');
      await request.response.close();

      if (code == null || code.isEmpty) {
        throw StateError('Authorization code not received from Google.');
      }

      final res = await _api.dio.post<Map<String, dynamic>>(
        '/api/auth/google/code',
        data: {
          'code': code,
          'redirectUri': redirectUri,
          'codeVerifier': verifier,
        },
      );
      return AuthSession(
        accessToken: res.data!['accessToken'] as String,
        user: UserSummary.fromJson(res.data!['user'] as Map<String, dynamic>),
      );
    } finally {
      await server.close();
    }
  }

  static String _randomUrlSafe(int length) {
    final rng = Random.secure();
    final bytes = List<int>.generate(length, (_) => rng.nextInt(256));
    return base64UrlEncode(bytes).replaceAll('=', '');
  }
}
