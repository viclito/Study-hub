package com.studyhub.config;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Publicly accessible Google Play compliance pages served over HTTPS from the production backend.
 */
@RestController
public class PublicPolicyController {

    private static final String BASE_STYLES = """
            * { box-sizing: border-box; }
            body {
              margin: 0;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              color: #1E211F;
              background: radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%),
                          radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%),
                          linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%);
              min-height: 100vh;
              padding: 32px 16px 56px;
              line-height: 1.62;
            }
            .card {
              max-width: 760px;
              margin: 0 auto;
              background: #ffffff;
              border-radius: 24px;
              padding: 32px 28px;
              box-shadow: 0 18px 46px rgba(30, 33, 31, 0.08);
              border: 1px solid rgba(44, 48, 46, 0.06);
            }
            h1 { margin: 0 0 6px; font-size: 28px; letter-spacing: -0.02em; }
            h2 { margin: 26px 0 8px; font-size: 18px; color: #1E211F; }
            p, li { color: #3F4441; font-size: 15px; }
            ul { padding-left: 20px; }
            .sub { color: #676B65; font-size: 13.5px; margin-bottom: 22px; }
            .pill {
              display: inline-block;
              background: linear-gradient(180deg, #FFC424 0%, #F5AA08 100%);
              color: #1E211F;
              font-weight: 700;
              font-size: 13px;
              padding: 6px 14px;
              border-radius: 999px;
              margin-bottom: 14px;
              text-decoration: none;
            }
            a { color: #9C6D00; font-weight: 600; }
            .warn {
              background: #FFF9E6;
              border: 1px solid rgba(245, 170, 8, 0.4);
              border-radius: 16px;
              padding: 14px 16px;
              margin: 18px 0;
            }
            """;

    @GetMapping(value = {"/privacy", "/privacy.html"}, produces = MediaType.TEXT_HTML_VALUE)
    public String privacyPolicy() {
        return """
                <!doctype html>
                <html lang="en">
                <head>
                  <meta charset="utf-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1" />
                  <title>Privacy Policy — bervic Study Center</title>
                  <style>{{STYLES}}</style>
                </head>
                <body>
                  <main class="card">
                    <span class="pill">bervic Study Center</span>
                    <h1>Privacy Policy</h1>
                    <p class="sub">Last updated: December 24, 2026</p>

                    <p>bervic Study Center (“we”, “our”, “us”) helps learners study together in 3D virtual study halls, track daily focus plans and exam scores, and communicate with friends and lobby lecturers. This policy explains what data we collect, how we use it, and how you can delete it at any time.</p>

                    <h2>1. Information We Collect</h2>
                    <ul>
                      <li><strong>Account information:</strong> Name, email address, username, optional Google Sign-In profile identifiers, account role (Student or Lecturer), and encrypted password hash (never stored in plain text).</li>
                      <li><strong>Study &amp; preference data:</strong> Focus durations, break logs, exam names and scores you enter, daily study plans, busy blocks, reminder/alarm settings, and avatar customization choices.</li>
                      <li><strong>Social &amp; lobby data:</strong> Friend requests, friendships, direct messages, lobby memberships, doubt board posts, and real-time in-room position/seat status while online.</li>
                      <li><strong>Device push token:</strong> Firebase Cloud Messaging (FCM) device token on Android so we can deliver incoming call alerts, messages, friend requests, and lecturer call-to-speak notifications.</li>
                      <li><strong>Camera &amp; Microphone:</strong> Only accessed when you actively join a voice/video study meeting or call. Audio/video is never recorded by us or stored on our servers.</li>
                    </ul>

                    <h2>2. How We Use Your Data</h2>
                    <ul>
                      <li>Authenticate you securely and sync your stats, plans, and avatar across Android, Windows Desktop, and Web.</li>
                      <li>Operate real-time multiplayer study lobbies, meetings, friend chat, and calling.</li>
                      <li>Deliver study check-in alarms, morning reminders, dynamic 10 PM pacing alerts, and social notifications.</li>
                      <li>Keep communities safe and respond to abuse or support requests.</li>
                    </ul>

                    <h2>3. Data Retention &amp; Security</h2>
                    <ul>
                      <li>All traffic between the app and our servers is encrypted in transit over HTTPS/WSS.</li>
                      <li>Direct messages, resolved friend requests, and whiteboard strokes older than <strong>7 days</strong> are automatically purged by our scheduled retention cleanup service.</li>
                      <li>We never sell your personal data and do not serve third-party advertising.</li>
                    </ul>

                    <h2>4. Your Rights &amp; Account Deletion</h2>
                    <p>You can permanently delete your account and all associated data directly inside the app (<strong>Tools &rarr; Delete Account</strong>) or follow the steps on our <a href="/delete-account">Account Deletion page</a>.</p>

                    <h2>5. Children&rsquo;s Privacy</h2>
                    <p>bervic Study Center is intended for learners aged 13 and older. We do not knowingly collect personal information from children under 13.</p>

                    <h2>6. Contact</h2>
                    <p>For privacy questions, data requests, or safety reports, email <a href="mailto:bersisvinslin@gmail.com">bersisvinslin@gmail.com</a>.</p>
                  </main>
                </body>
                </html>
                """.replace("{{STYLES}}", BASE_STYLES);
    }

    @GetMapping(value = {"/delete-account", "/delete-account.html"}, produces = MediaType.TEXT_HTML_VALUE)
    public String deleteAccountPage() {
        return """
                <!doctype html>
                <html lang="en">
                <head>
                  <meta charset="utf-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1" />
                  <title>Delete Account — bervic Study Center</title>
                  <style>{{STYLES}}</style>
                </head>
                <body>
                  <main class="card">
                    <span class="pill">bervic Study Center</span>
                    <h1>Delete Your Account</h1>
                    <p class="sub">Permanent account &amp; data removal</p>

                    <div class="warn">
                      <strong>What gets deleted immediately:</strong> Your profile, email/username, Google link, study stats, exam logs, daily plans, alarm preferences, avatar settings, friendships, friend requests, direct messages, lobby memberships, doubt posts, whiteboard strokes, and registered push tokens. This action cannot be undone.
                    </div>

                    <h2>Option 1: Delete Instantly In-App (Recommended)</h2>
                    <ul>
                      <li>Open <strong>bervic Study Center</strong> and sign in to your account.</li>
                      <li>Tap <strong>Tools</strong> in the bottom bar.</li>
                      <li>Scroll down and tap <strong>Delete Account</strong>, then confirm.</li>
                      <li>Your account and all server data are deleted immediately and you are signed out.</li>
                    </ul>

                    <h2>Option 2: Request Deletion via Email</h2>
                    <p>If you cannot access the app, email <a href="mailto:bersisvinslin@gmail.com?subject=Delete%20my%20bervic%20Study%20Center%20account">bersisvinslin@gmail.com</a> from your registered email address with the subject <strong>“Delete my bervic Study Center account”</strong>. We process email deletion requests within 7 days.</p>

                    <p style="margin-top:26px;"><a href="/privacy">&larr; Back to Privacy Policy</a></p>
                  </main>
                </body>
                </html>
                """.replace("{{STYLES}}", BASE_STYLES);
    }
}
