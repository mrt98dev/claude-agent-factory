---
name: stack-flutter-mobile
description: 'Team conventions for Flutter apps: feature-first structure, state handling, navigation, API/local storage, responsive UI and testing. Fallback when the official flutter pack is not installed.'
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# Flutter conventions (fallback)

Prefer the official `flutter` pack (`skills add flutter`) when available; these are the team's minimum rules.

- **Feature-first:** separate presentation (widgets/screens), state (controller/bloc/provider), domain (use cases) and data (repository/datasource/model).
- **Lifecycle & state:** handle loading, empty, error and data states; dispose controllers/subscriptions correctly.
- **Network & UX:** handle offline/timeout, paginate long lists, give clear feedback on user actions, support all screen sizes.
- **Verify:** `flutter analyze` and `flutter test` with zero warnings before handover.
