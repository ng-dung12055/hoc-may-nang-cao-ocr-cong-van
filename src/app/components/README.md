# Component Architecture

Components are grouped by responsibility so each user role and shared domain has a clear place.

- `admin/`: screens for system administrators.
- `vtdv/`: screens for văn thư đơn vị.
- `vtpb/`: screens for văn thư phòng ban.
- `tp/`: screens for trưởng phòng.
- `ld/`: screens for lãnh đạo.
- `auth/`: authentication and login screens.
- `layout/`: app shells, navigation, and layout wrappers.
- `documents/`: document processing, review, and workflow screens that are not role-specific.
- `signature/`: digital signing, signature preview, validation, and signature library screens.
- `system/`: legacy/common system management screens.
- `dashboard/`: legacy/common dashboard and report screens.
- `shared/`: reusable business components, charts, profile, search, and role settings.
- `ui/`: low-level UI primitives.
- `figma/`: generated Figma helper components.
