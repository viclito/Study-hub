---
name: clarify-before-changing
description: Ask short clarifying questions before modifying existing app behavior whenever requirements are ambiguous, underspecified, or might revert/alter a previously working feature. Activate for feature changes, bug fixes, or UX tweaks in StudyHub where two interpretations exist.
---

# Clarify Before Changing Existing Behavior

When the user asks to change, fix, or adjust any StudyHub feature:

1. **Check existing behavior first.** Inspect the current code and recent behavior before deciding how to alter it.
2. **Ask before overwriting when there is any doubt.** If the request could reasonably mean two different things (for example: pause timer vs keep running in background, keep existing zone rules vs replace them, change layout vs hide controls, or revert a previous behavior), **stop and ask one short, direct question** presenting the exact options (Option A vs Option B) before editing code.
3. **Never silently remove or reverse a previously working feature.** State explicitly what currently happens and what will change, especially for core flows (study timers, alarms, lobbies, Co-Study/Meeting permissions, WebRTC calls, cloud sync, authentication, and 3D room behavior).
4. **Act immediately only once clear.** When the user's intent is unambiguous or they confirm an option, proceed cleanly without unnecessary back-and-forth.
