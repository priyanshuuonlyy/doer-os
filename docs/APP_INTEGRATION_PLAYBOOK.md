# Doer App Integration Playbook

## Goal

Give Doer the strongest possible app integration layer without faking browser capabilities.

## Browser-safe routes

- Official web handoff
  Use the real web app in a secure browser window or tab when the provider blocks iframe login.
- Deep links
  Launch supported routes such as inboxes, profiles, Messenger, or click-to-chat flows.
- Local vault persistence
  Keep copied notes, prompts, replies, and summaries inside Doer after the user returns.

## Platform routes

- Facebook
  Use Facebook Login, Share Dialog, and approved permissions through a Meta app.
- Instagram
  Use official Meta platform routes for eligible professional accounts and approved permissions.
- WhatsApp
  Use the official consumer web app for QR-linked browsing, or the Cloud API for business automation.

## Not possible in a normal website

- Force private consumer apps to render their full authenticated experience inside an iframe when the provider blocks framing.
- Read or control another native app already playing on the operating system.
- Bypass provider login, consent, review, or app-permission requirements.

## Best production path

1. Keep consumer usage on official web surfaces.
2. Use Doer as the dashboard, note vault, launcher, and research layer.
3. Add provider APIs where the account type and permissions allow it.
4. If true in-app private webviews are required, move the project to Electron or Tauri.
