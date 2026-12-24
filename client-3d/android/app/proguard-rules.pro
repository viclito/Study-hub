# Keep line numbers for crash stack traces in Play Console
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Keep all Capacitor core classes, bridge, and @CapacitorPlugin / @PluginMethod annotations
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @android.webkit.JavascriptInterface <methods>;
}

# Keep all bervic Study Center native plugins, alarm receivers, and FCM service
-keep class com.studyhub.app.** { *; }

# Keep Capgo Social Login / Google Sign-In
-keep class ee.forgr.capacitor.social.login.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class com.google.firebase.** { *; }
-dontwarn com.google.android.gms.**
-dontwarn com.google.firebase.**
-dontwarn org.apache.**
-dontwarn javax.annotation.**
