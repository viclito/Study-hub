class UserSummary {
  const UserSummary({
    required this.id,
    required this.email,
    required this.displayName,
    this.avatarUrl,
    this.helperPoints = 0,
  });

  final String id;
  final String email;
  final String displayName;
  final String? avatarUrl;
  final int helperPoints;

  factory UserSummary.fromJson(Map<String, dynamic> json) {
    return UserSummary(
      id: json['id'] as String,
      email: json['email'] as String,
      displayName: json['displayName'] as String,
      avatarUrl: json['avatarUrl'] as String?,
      helperPoints: (json['helperPoints'] as num?)?.toInt() ?? 0,
    );
  }
}

class AuthSession {
  const AuthSession({
    required this.accessToken,
    required this.user,
    this.isOfflinePreview = false,
  });

  final String accessToken;
  final UserSummary user;
  final bool isOfflinePreview;
}
