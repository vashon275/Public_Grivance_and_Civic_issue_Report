# CivicConnect

**Municipal Public Grievance, Spatial Issue Tracking, and AI-Assisted Triage Platform**

[![React](https://img.shields.io/badge/React-19.0-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%7C%20Firestore%20%7C%20Storage-DD2C00?style=flat-square&logo=firebase&logoColor=white)](https://firebase.google.com/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-GenAI_SDK-4285F4?style=flat-square&logo=google&logoColor=white)](https://ai.google.dev/)
[![Google Maps](https://img.shields.io/badge/Google_Maps-Platform-34A853?style=flat-square&logo=googlemaps&logoColor=white)](https://developers.google.com/maps)

CivicConnect is a full-stack public grievance and municipal infrastructure reporting system connecting **Citizens**, **Administrators**, and **Department Officers** inside a unified, role-gated operational workflow. The platform pairs a React 19 + TypeScript command workspace with an Express backend, Firebase Authentication, Cloud Firestore security rules, Firebase Storage evidence management, Google Maps spatial pin visualization, and server-side Google Gemini AI vision and triage analysis. It also includes a strictly isolated, in-memory **Demo Sandbox** for evaluating every user role without writing to live municipal databases.

- **Repository:** [vashon275/Public_Grivance_and_Civic_issue_Report](https://github.com/vashon275/Public_Grivance_and_Civic_issue_Report)
- **Primary Branch:** `main`
- **Package Name:** `react-example` (configured as `"name": "react-example"` in `package.json`; branded as **CivicConnect** across UI metadata and runtime configuration)
- **Live & Sandbox Modes:** Authenticated Live Portal (Cloud Firestore) and isolated in-memory Demo Sandbox (`?autostart=1`)

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Key Features](#2-key-features)
3. [System Architecture](#3-system-architecture)
4. [Application Workflow](#4-application-workflow)
5. [Database Architecture](#5-database-architecture)
6. [User Role Architecture](#6-user-role-architecture)
7. [Technology Stack](#7-technology-stack)
8. [Project Structure](#8-project-structure)
9. [Installation and Setup](#9-installation-and-setup)
10. [Environment Variables](#10-environment-variables)
11. [API Documentation](#11-api-documentation)
12. [AI/ML Architecture](#12-aiml-architecture)
13. [Screenshots](#13-screenshots)
14. [Security](#14-security)
15. [Future Enhancements](#15-future-enhancements)
16. [Contribution Guidelines](#16-contribution-guidelines)
17. [License](#17-license)
18. [Author Information](#18-author-information)

---

## 1. Project Overview

### Problem Statement

Municipal service requests—such as potholes, overflowing waste bins, pressurized water main leaks, blocked storm drains, streetlight outages, and damaged footpaths—are frequently delayed by fragmented intake channels and manual triage. Traditional portals face four recurring engineering and operational challenges:

- **Unstructured Intake & Misrouting:** Citizens often submit vague descriptions or select mismatched departments, creating manual sorting backlogs.
- **Duplicate Issue Reporting:** Multiple residents report the same physical defect on overlapping blocks without spatial awareness of nearby active tickets.
- **Opacity & Lack of Auditability:** Citizens and field teams lack synchronized status tracking, immutable event timelines, and photographic proof of completion.
- **PII Exposure Risks:** Public or map-facing civic datasets risk leaking reporter contact details (`email`, `phone`, `ward`) if identity records are not isolated at the database schema and security-rule level.

### Proposed Solution

CivicConnect implements a structured, privacy-preserving civic grievance pipeline:

- **Photo-First AI Intake:** Citizens can upload or capture an issue photograph, which is optimized client-side and analyzed server-side via Gemini multimodal vision (`POST /api/ai/scan-image`) to auto-populate the title, description, category, priority, department code, and safety hazard flag.
- **Spatial Awareness & Deduplication:** Interactive Google Maps pin picking, browser GPS capture, server-side reverse geocoding (`POST /api/geo/reverse`), and client-side Haversine proximity filtering (`<= 350m` against non-PII `issuePins`) detect nearby existing reports prior to submission.
- **Transactional Tracking & Immutable Audit Trail:** Every live submission atomically increments a per-year counter (`counters/complaints_YYYY`) to issue sequential IDs (`CC-YYYY-NNNNNN`), creates a non-PII pin projection (`issuePins`), appends an immutable `events` subcollection entry, and dispatches scoped `notifications`.
- **Enforced Role Isolation:** Cloud Firestore security rules (`firestore.rules`) strictly separate PII (`usersPrivate`), public map pins (`issuePins`), citizen filings, admin verification/dispatch overrides, and officer-scoped field execution.
- **Zero-Risk Evaluation Sandbox:** Built-in Demo Sandbox mode (`src/data/sandboxData.ts`) simulates Citizen, Admin, and Department Officer views purely in memory with zero Firestore writes.

### Project Objectives

1. Reduce citizen filing friction through automated vision-to-form extraction and interactive GPS/map pin placement.
2. Provide administrators with a unified verification, department routing, SLA configuration, user-role governance, and analytics console.
3. Equip department field officers with a focused, role-scoped work queue and before/after photographic resolution logging.
4. Enforce strict schema validation, state-machine progression, and PII isolation across both client logic (`civicLogic.ts`) and database security rules (`firestore.rules`).

### Real-World Use Cases

- **Municipal 311 Intake Portal:** Residents report infrastructure hazards on desktop or mobile (including rear camera capture via `capture="environment"`) and receive deterministic `CC-2026-XXXXXX` tracking IDs.
- **Public Works & Roads Dispatch:** Field engineers inspect pothole and sidewalk uplift locations on the map, update repair status from `assigned` to `in_progress`, and attach hot-mix resurfacing completion photos upon closure.
- **Emergency Utility Escalation:** AI triage flags critical public-safety hazards (e.g., pressurized water main leaks, live electrical hazards, open manholes) for expedited admin verification and `WDS` / `ELC` routing.
- **Civic Operations Analytics:** Municipal supervisors monitor category distributions, resolution rates, open critical backlogs, and export formula-safe CSV reports for operational reviews.

---

## 2. Key Features

### Citizen Module

- **Google OAuth Authentication:** Verified Google Sign-In via Firebase Authentication (`signInWithPopup`), automatically provisioning `userProfiles` and isolated `usersPrivate` records.
- **Photo-First AI Issue Scanner:** Drag-and-drop, file selection, or mobile camera upload (up to 4 JPG/PNG/WebP photos, max 5 MB each) with client-side canvas downscaling (`1280px` max, JPEG `0.85`) and automated Gemini Vision issue detection (`POST /api/ai/scan-image`).
- **Text Triage & Duplicate Detection:** Optional manual text analysis (`POST /api/ai/triage` in Live mode; deterministic keyword heuristic in Demo Sandbox) recommending category, priority, department code, and flagging potential duplicates within 350 meters.
- **Interactive Mapping & GPS Capture:** Google Maps pin picker (`CivicMap`), browser geolocation (`navigator.geolocation`), manual coordinate inputs, and server-side reverse geocoding (`POST /api/geo/reverse`) to populate street addresses.
- **Nearby Issue Awareness:** Live list of existing non-rejected reports within `350m` calculated via Haversine distance (`findNearbyComplaints`).
- **Personal Complaint Queue & Inspection:** Search by tracking ID, title, or address; filter by status and category; inspect full details, embedded location map, photographs, and chronological status timeline in `ComplaintDetailDrawer`.
- **Notifications & Private Contact Profile:** Real-time unread notification badge (`notifications` collection) with mark-as-read support, plus a dedicated `Contact Info` tab to manage optional phone number and ward/neighborhood in `usersPrivate`.
- **CSV Export:** Export personal filtered complaint records to CSV with spreadsheet formula-injection sanitization.

### Admin Module

- **Executive KPI Strip & Interactive Analytics:** Live summary metrics (`Total Reports`, `Pending Review`, `Active Work`, `Resolved Rate`) paired with Recharts visualizations (`Complaints by Category` horizontal bar chart, `Complaints by Status` donut chart, and `Complaints by Priority` bar chart tracking open criticals).
- **Citywide Complaint Queue & Map:** Full visibility across all submitted complaints, multi-facet filtering, formula-safe CSV export, and interactive `City Map` with status-colored markers and clickable `InfoWindow` inspection.
- **Verification, Routing & Lifecycle Override:** Update complaint `status` (`submitted`, `verified`, `assigned`, `in_progress`, `resolved`, `rejected`), adjust `priority`, route to a municipal department, assign an active `officer`, and record verification notes—atomically updating `complaints`, `issuePins`, immutable `events`, and dispatching notifications to both the reporter and newly assigned officer.
- **Municipal Department Registry:** View active departments and create new departments (`departments` collection) with custom uppercase codes (`2–16` chars), target SLA hours (`1–720`), and descriptions.
- **User Role & Team Governance:** Manage `userProfiles` roles (`citizen`, `officer`, `admin`) and department affiliations from the `Users & Roles` view.

### Department Officer Module

- **Scoped Field Queue:** Displays strictly complaints assigned to the authenticated officer (`assignedOfficerId == profile.uid`).
- **Field Operations Map:** Interactive `Field Map` plotting all assigned issue coordinates with status indicators.
- **Assignment Notifications:** In-app notification alerts when administrators assign new complaints.
- **Field Progress & Resolution Logging:** Transition active (non-terminal) assigned complaints to `in_progress` or `resolved`, record repair notes (minimum 5 characters required to resolve), and upload completion photographs (`resolutionPhotoUrls`, up to 4 total photos) to Firebase Storage, updating `issuePins`, immutable `events`, and notifying the reporting citizen.

### Demo Sandbox Module (Evaluation Mode)

- **Zero-Database Simulation:** Preloaded in-memory dataset (`src/data/sandboxData.ts`) featuring 5 departments (`PWD`, `SAN`, `WDS`, `ELC`, `GEN`), 5 sample user personas, 8 civic complaints, 6 timeline events, and 3 sample notifications.
- **Instant Role Switching:** Toggle live between `citizen`, `admin`, and `officer` perspectives from the sidebar without authentication or Firestore mutations.

---

## 3. System Architecture

CivicConnect separates client presentation, Firebase client-SDK persistence, and an Express API gateway that protects Gemini AI keys, verifies Firebase ID tokens, enforces rate limits, and proxies Google Maps reverse geocoding.

```mermaid
flowchart TB
    subgraph Client["Client Layer - React 19 + Vite SPA"]
        LV["LandingView - Public Entry & Portal Switcher"]
        WS["WorkspaceShell - Role-Scoped Shell & Sandbox Switcher"]
        CF["ComplaintForm - 3-Step Intake, Canvas Resize & 350m Check"]
        CM["CivicMap - Google Maps Picker & Status Pin Viewer"]
        AV["AnalyticsView - Recharts KPIs & Distribution Charts"]
        CD["ComplaintDetailDrawer - Inspection, Assignment & Timeline"]
        CS["civicService.ts - Firebase SDK & REST Client"]
        CL["civicLogic.ts - Validation, State Machine & CSV Guard"]
    end

    subgraph Server["Backend Layer - Express 4 Server (server.ts)"]
        RL["Per-IP Sliding-Window Rate Limiter & Zod Schemas"]
        FA["requireFirebaseAuth Middleware"]
        R1["GET /api/health"]
        R2["POST /api/ai/scan-image"]
        R3["POST /api/ai/triage"]
        R4["POST /api/geo/reverse"]
    end

    subgraph External["External Google AI & Maps Services"]
        GEM["Google Gemini API - @google/genai (gemini-helium)"]
        GMAP["Google Maps JS API & Geocoding REST API"]
        IDTK["Firebase Identity Toolkit (accounts:lookup)"]
    end

    subgraph Firebase["Firebase Platform (Client SDK + Security Rules)"]
        AUTH["Firebase Authentication - Google OAuth Popup"]
        FS["Cloud Firestore - Enforced by firestore.rules"]
        ST["Firebase Storage - Issue & Resolution Photos"]
    end

    LV --> WS
    WS --> CF
    WS --> CM
    WS --> AV
    WS --> CD
    CF --> CL
    CF --> CS
    CD --> CS
    CM --> CS

    CS -->|"Google Sign-In & ID Tokens"| AUTH
    CS -->|"Transactions, Queries & Batch Writes"| FS
    CS -->|"Image Uploads (max 5 MB)"| ST
    CM -->|"Interactive Map Tiles & Pins"| GMAP

    CS -->|"JSON + Base64 Image"| R2
    CS -->|"Bearer ID Token + Draft"| R3
    CS -->|"Coordinates (lat, lng)"| R4

    R2 --> RL
    R3 --> FA --> RL
    R4 --> RL
    FA -->|"Verify ID Token"| IDTK
    R2 -->|"Multimodal Vision JSON Schema"| GEM
    R3 -->|"Text Triage & Duplicate JSON Schema"| GEM
    R4 -->|"Reverse Geocoding Proxy"| GMAP
```

### Architectural Notes

- **Direct-to-Firestore Data Plane:** Complaint CRUD, sequential ID transactions, department registry writes, and notifications execute directly via the Firebase Web SDK (`src/lib/civicService.ts`) and are authorized by `firestore.rules`—not through Express REST proxies.
- **Server-Side Secret Boundary:** `GEMINI_API_KEY` stays strictly on the Express backend (`server.ts`). The server also reads the public `apiKey` from `firebase-applet-config.json` to verify Firebase Auth ID tokens against Google's Identity Toolkit REST API without requiring Firebase Admin service-account credentials.
- **Single-Port Serving:** In development (`NODE_ENV !== 'production'`), Express mounts Vite in `middlewareMode`. In production (`NODE_ENV === 'production'`), Express serves static assets compiled into `dist/`.

---

## 4. Application Workflow

The diagram below traces the complete complaint lifecycle from intake through verification, assignment, field execution, and terminal closure.

```mermaid
flowchart TD
    A["Citizen Starts Report in Live Portal or Demo Sandbox"] --> B{"Upload Issue Photo?"}
    B -->|"Yes (JPG/PNG/WebP <= 5 MB)"| C["Canvas Resize (max 1280px) & POST /api/ai/scan-image"]
    C -->|"Issue Detected"| D["Auto-Fill Title, Description, Category, Priority & AI Rationale"]
    C -->|"No Defect or Skip"| E["Manual Entry in ComplaintForm"]
    B -->|"No"| E

    D --> F["Pin Location on Google Maps or Capture Browser GPS"]
    E --> F
    F --> G["POST /api/geo/reverse for Street Address"]
    G --> H["Haversine Nearby Check <= 350m via issuePins"]
    H --> I{"Run Text Triage?"}
    I -->|"Live Mode"| J["POST /api/ai/triage (Authenticated Gemini Analysis)"]
    I -->|"Sandbox Mode"| K["Client-Side Keyword Heuristic Triage"]
    I -->|"Skip"| L["validateComplaintDraft() Client Validation"]
    J --> L
    K --> L

    L --> M["Upload Photos to Firebase Storage (Live Mode)"]
    M --> N["Firestore Transaction: Increment counters/complaints_YYYY & Create Complaint (submitted) + issuePin"]
    N --> O["Batch Write: Immutable 'created' Event & Citizen Notification"]

    O --> P["Admin Reviews Report in Workspace"]
    P --> Q{"Verification Decision"}
    Q -->|"Reject"| R["Status: rejected (Terminal) + Event + Citizen Notification"]
    Q -->|"Verify Only"| S["Status: verified + Event + Citizen Notification"]
    Q -->|"Assign Department & Officer"| T["Status: assigned + Event + Citizen & Officer Notifications"]
    S --> T

    T --> U["Department Officer Views Assigned Queue & Field Map"]
    U --> V["Officer Updates Status: in_progress + Field Note"]
    V --> W["Officer Completes Repair: resolved + Resolution Note + Completion Photos"]
    W --> X["Update Complaint & issuePin + Immutable Event + Citizen Notification"]
    X --> Y["Terminal State (Locked for Officers; Admin Override Available)"]
```

### Status State Machine (`src/utils/civicLogic.ts` & `firestore.rules`)

| Current Status | Allowed Forward Transitions (`civicLogic.ts`) | Officer Rule Scope (`firestore.rules`) | Admin Rule Scope (`firestore.rules`) |
| :--- | :--- | :--- | :--- |
| `submitted` | `verified`, `assigned`, `rejected` | Cannot modify unassigned complaints | Full lifecycle & assignment update |
| `verified` | `assigned`, `in_progress`, `rejected` | Cannot modify until assigned | Full lifecycle & assignment update |
| `assigned` | `in_progress`, `resolved`, `rejected` | Can transition to `in_progress` or `resolved` | Full lifecycle & assignment update |
| `in_progress` | `resolved`, `rejected` | Can transition to `in_progress` or `resolved` | Full lifecycle & assignment update |
| `resolved` | *(Terminal)* | Locked (`PERMISSION_DENIED`) | Full override allowed |
| `rejected` | *(Terminal)* | Locked (`PERMISSION_DENIED`) | Full override allowed |

---

## 5. Database Architecture

CivicConnect uses Cloud Firestore (configured against database ID specified in `firebase-applet-config.json`) with a schema formally defined in `firebase-blueprint.json` and enforced field-by-field in `firestore.rules`.

```mermaid
erDiagram
    USER_PROFILES {
        string uid PK
        string displayName
        string role
        string departmentId FK
        string departmentName
        boolean active
        timestamp createdAt
        timestamp updatedAt
    }

    USERS_PRIVATE {
        string uid PK
        string email
        string phone
        string ward
        timestamp createdAt
        timestamp updatedAt
    }

    ADMINS {
        string uid PK
        string displayName
        string role
        string departmentId
        string departmentName
        boolean active
        timestamp createdAt
        timestamp updatedAt
    }

    DEPARTMENTS {
        string id PK
        string name
        string code
        string description
        int slaHours
        boolean active
        array categories
        timestamp createdAt
        timestamp updatedAt
    }

    COUNTERS {
        int year PK
        int seq
        timestamp updatedAt
    }

    COMPLAINTS {
        string id PK
        string complaintNumber
        string title
        string description
        string category
        string priority
        string status
        string reporterId FK
        string reporterName
        string departmentId FK
        string departmentName
        string assignedOfficerId FK
        string assignedOfficerName
        number locationLat
        number locationLng
        string locationAddress
        array issuePhotoUrls
        array resolutionPhotoUrls
        string resolutionNote
        string adminNote
        string aiSuggestedCategory
        string aiSuggestedPriority
        string aiSuggestedDepartmentCode
        string aiRationale
        string duplicateOfNumber
        number duplicateConfidence
        timestamp createdAt
        timestamp updatedAt
    }

    COMPLAINT_EVENTS {
        string id PK
        string complaintId FK
        string eventType
        string message
        string actorId FK
        string actorName
        string actorRole
        timestamp createdAt
    }

    ISSUE_PINS {
        string complaintId PK
        string complaintNumber
        string title
        string category
        string priority
        string status
        number locationLat
        number locationLng
        string descriptionExcerpt
        timestamp createdAt
        timestamp updatedAt
    }

    NOTIFICATIONS {
        string id PK
        string userId FK
        string complaintId FK
        string complaintNumber
        string title
        string message
        boolean read
        timestamp createdAt
    }

    USER_PROFILES ||--|| USERS_PRIVATE : "isolates PII for"
    USER_PROFILES ||--o| ADMINS : "grants admin marker"
    DEPARTMENTS ||--o{ USER_PROFILES : "affiliates officers"
    USER_PROFILES ||--o{ COMPLAINTS : "reports as citizen"
    USER_PROFILES ||--o{ COMPLAINTS : "assigned as officer"
    DEPARTMENTS ||--o{ COMPLAINTS : "routed to"
    COUNTERS ||--o{ COMPLAINTS : "generates CC-YYYY-NNNNNN"
    COMPLAINTS ||--|{ COMPLAINT_EVENTS : "audits via subcollection"
    COMPLAINTS ||--|| ISSUE_PINS : "projects non-PII map pin"
    COMPLAINTS ||--o{ NOTIFICATIONS : "triggers updates for"
    USER_PROFILES ||--o{ NOTIFICATIONS : "receives"
```

### Firestore Collections Reference

| Collection Path | Schema Entity | PII Contained | Purpose |
| :--- | :--- | :--- | :--- |
| `/admins/{userId}` | `UserProfile` | None | Trusted admin marker documents evaluated by `isAdmin()` in `firestore.rules`. |
| `/userProfiles/{userId}` | `UserProfile` | None | Non-PII directory storing display name, role (`citizen`, `officer`, `admin`), department affiliation, and active flag. |
| `/usersPrivate/{userId}` | `UserPrivate` | Yes (`email`, `phone`, `ward`) | Isolated contact details readable strictly by the record owner and verified Admins. |
| `/departments/{deptId}` | `Department` | None | Municipal department registry with department `code`, SLA target (`1–720` hours), and handled categories. |
| `/counters/{counterId}` | `ComplaintCounter` | None | Annual sequential counter (`complaints_YYYY`) incremented transactionally to mint `CC-YYYY-NNNNNN` IDs. |
| `/complaints/{complaintId}` | `Complaint` | None | Core grievance record storing description, coordinates, AI triage hints, assignment metadata, and photo URLs. |
| `/complaints/{complaintId}/events/{eventId}` | `ComplaintEvent` | None | Immutable audit timeline entries (`created`, `verified`, `assigned`, `in_progress`, `resolved`, `rejected`, `note`). |
| `/issuePins/{complaintId}` | `ComplaintPin` | None | Lightweight public pin projection (`title`, `category`, `status`, coordinates, 240-char excerpt) for map rendering and 350m deduplication. |
| `/notifications/{notificationId}` | `Notification` | None | Per-user status update alerts (`read` flag toggleable only by recipient). |

### Firebase Storage Layout

Uploaded issue and resolution photographs are stored via `uploadComplaintPhoto()` in `src/lib/civicService.ts` at:

```text
complaints/{complaintId}/{kind}/{timestamp}_{sanitizedFilename}
```

- `kind`: `'issue'` (citizen upload) or `'resolution'` (officer upload)
- Accepted MIME types: `image/jpeg`, `image/png`, `image/webp` (max `5 MB` per file, max `4` photos per field)

---

## 6. User Role Architecture

CivicConnect defines three distinct user roles (`citizen`, `officer`, `admin`) enforced across UI navigation (`WorkspaceShell.tsx`, `App.tsx`) and Cloud Firestore security rules (`firestore.rules`).

| Capability / Resource | Citizen (`citizen`) | Department Officer (`officer`) | Administrator (`admin`) |
| :--- | :--- | :--- | :--- |
| **Default Registration Role** | Auto-assigned (`role == 'citizen'`, `active == true`, `departmentId == ''`) | Promoted by Admin | Promoted by Admin or `BOOTSTRAP_ADMIN_EMAIL` |
| **Create Complaint & Pin** | Yes (`reporterId == uid`, `status == 'submitted'`, `assignedOfficerId == ''`) | Yes (if filing as verified user) | Yes |
| **Read Complaints** | Own reports only (`reporterId == uid`) | Assigned queue only (`assignedOfficerId == uid`) | All complaints citywide |
| **Update Complaint Lifecycle** | No (`PERMISSION_DENIED`) | Assigned non-terminal complaints only (`in_progress`, `resolved`; restricted keys) | Full lifecycle, department/officer assignment, priority, and terminal override |
| **Delete Complaint / Pin** | No | No | Yes |
| **View Citywide Issue Pins** | Yes (non-rejected + resolved pins via `issuePins`) | Yes | Yes |
| **Append Timeline Events** | On own complaints (`actorRole == 'citizen'`) | On assigned complaints (`actorRole == 'officer'`) | On any complaint (`actorRole == 'admin'`) |
| **Manage Departments** | Read active/listed departments | Read active/listed departments | Create, update, delete departments |
| **Manage Users & Roles** | Edit own `displayName` in `userProfiles`; edit own `phone`/`ward` in `usersPrivate` | Same self-profile permissions | Read/update `userProfiles` in UI; read/update `usersPrivate` & `/admins/{uid}` per `firestore.rules` |
| **Analytics Dashboard** | Hidden | Hidden | Full Recharts analytics suite |
| **CSV Export** | Filtered own complaints | Filtered assigned complaints | Filtered citywide complaints |

> **Architectural Implementation Note:** In `firestore.rules`, administrative privileges (`isAdmin()`) are granted to the verified `BOOTSTRAP_ADMIN_EMAIL` or users with a marker document in `/admins/{uid}`, while `App.tsx` updates `userProfiles/{uid}.role` in the **Users & Roles** panel. When promoting a live admin via the database, ensure a corresponding document also exists in `/admins/{uid}`.

---

## 7. Technology Stack

| Layer | Technology | Version (from `package.json`) | Purpose in CivicConnect |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React & React DOM | `^19.0.1` | Component-driven SPA rendering landing page, workspace shell, forms, maps, and drawers |
| **Language** | TypeScript | `^7.0.2` (plus `@types/node@^22.14.0`) | End-to-end static typing across UI, domain types, business logic, and Express server |
| **Build Tooling** | Vite & `@vitejs/plugin-react` | `^8.3.0` / `^6.1.1` | Development middleware integration with Express and production bundle generation (`dist/`) |
| **Styling & Icons** | Tailwind CSS (`@tailwindcss/vite`) & `lucide-react` | `^4.3.3` / `^0.546.0` | Utility-first styling, custom dark command-center theme (`index.css`), and vector icons |
| **Data Visualization** | Recharts | `^3.11.3` | Responsive bar and donut charts in `AnalyticsView.tsx` |
| **Mapping & Geolocation** | `@vis.gl/react-google-maps` | `^1.10.2` | Google Maps rendering, `AdvancedMarker`, `Pin`, and `InfoWindow` components |
| **Backend Server** | Express (`express`) | `^4.21.2` | HTTP server, rate limiting, Firebase ID token verification, AI/Geo API proxies, and static hosting |
| **Schema Validation** | Zod | `^4.6.7` | Strict runtime payload validation on `/api/ai/scan-image`, `/api/ai/triage`, and `/api/geo/reverse` |
| **AI / Vision SDK** | `@google/genai` | `^2.4.0` | Server-side Gemini (`gemini-helium`) structured-output multimodal image scan and text triage |
| **BaaS & Persistence** | Firebase Web SDK (`firebase`) | `^13.5.1` | Google OAuth authentication, Cloud Firestore queries/transactions/batches, and Storage photo uploads |
| **Config & Dev Runtime** | `dotenv`, `tsx`, `esbuild` | `^17.2.3`, `^4.21.0`, `^0.25.0` | Environment loading and TypeScript execution for `server.ts` and unit tests |
| **Linting & Security Rules** | ESLint & `@firebase/eslint-plugin-security-rules` | `^10.17.0` / `^0.0.2` | Automated security linting of `firestore.rules` |

---

## 8. Project Structure

```text
Public_Grivance_and_Civic_issue_Report/
├── .env.example                       # Template for Gemini, Google Maps, and App URL environment variables
├── .gitignore                         # Excludes node_modules, build/dist/coverage, logs, and local .env* files
├── .gmp_cache/                        # Cached Google Maps Platform guidelines and compliance reference docs
│   ├── compliance-review.md
│   ├── gmp-framework-react.md
│   └── index.json
├── DRAFT_firestore.rules              # Draft copy synchronized with firestore.rules
├── bun.lock                           # Bun lockfile for reproducible dependency resolution
├── eslint.config.js                   # ESLint flat config enabling @firebase/eslint-plugin-security-rules
├── firebase-applet-config.json        # Firebase project identifiers, Auth domain, Storage bucket, and Firestore DB ID
├── firebase-blueprint.json            # Canonical JSON schema & collection mapping for all 9 Firestore paths
├── firestore.rules                    # Production Cloud Firestore security rules (default-deny + blueprint validation)
├── index.html                         # HTML shell, OpenGraph metadata, and Google Fonts (Jakarta, Public Sans, IBM Plex Mono)
├── metadata.json                      # Application manifest ("CivicConnect", geolocation permission, server-side Gemini flag)
├── package.json                       # Dependencies and npm scripts (dev, build, start, preview, clean, lint)
├── README.md                          # Project technical documentation
├── security_spec.md                   # Security data invariants and "Dirty Dozen" attack test specifications
├── server.ts                          # Express 4 server: Vite dev middleware, rate limiter, auth verifier, AI & Geo APIs
├── tsconfig.json                      # TypeScript compiler options (ES2022, bundler resolution, @/* path alias)
├── vite.config.ts                     # Vite build config, Tailwind plugin, React dedupe, and unbundled asset copier
└── src/
    ├── App.tsx                        # Main application controller (landing, sandbox, and live Firestore workspaces)
    ├── index.css                      # Tailwind v4 @theme tokens and smart-city command surface styling
    ├── main.tsx                       # React root mount, ErrorBoundary wrapper, and Google Maps quota listener
    ├── assets/
    │   └── images/                    # Static plaza hero and demo sandbox sample photographs
    │       ├── civic_hero_plaza_1797987830613.jpg
    │       ├── sandbox_pothole_road_1797987833851.jpg
    │       ├── sandbox_resolved_road_1797987832832.jpg
    │       └── sandbox_streetlight_outage_1797987830533.jpg
    ├── components/
    │   ├── AnalyticsView.tsx          # Recharts category bar, status donut, and priority bar visualizations
    │   ├── CivicMap.tsx               # Google Maps interactive pin picker, GPS capture, and status pin viewer
    │   ├── ComplaintDetailDrawer.tsx  # Slide-over inspection drawer, admin/officer forms, and timeline history
    │   ├── ComplaintForm.tsx          # 3-step complaint submission form with AI photo scan, text triage, and map picker
    │   ├── ErrorBoundary.tsx          # React error boundary formatting structured FirestoreErrorInfo payloads
    │   ├── LandingView.tsx            # Public landing page with 3-zone header, split hero, workflow strip, and role cards
    │   └── WorkspaceShell.tsx         # Responsive sidebar/topbar command shell with Demo Sandbox role switcher
    ├── data/
    │   └── sandboxData.ts             # Isolated in-memory demo departments, users, complaints, events, and notifications
    ├── lib/
    │   ├── civicService.ts            # Firestore queries/transactions/batches, Storage uploads, and Express API callers
    │   └── firebase.ts                # Firebase App, Auth, Firestore, Storage initialization and structured error helper
    ├── types/
    │   └── civic.ts                   # Shared TypeScript interfaces, enums, and human-readable label maps
    └── utils/
        ├── civicLogic.ts              # Blueprint limits, Haversine distance, state transitions, CSV guard, metrics
        └── civicLogic.test.ts         # Node test runner unit suite covering core domain logic
```

---

## 9. Installation and Setup

### Prerequisites

- **Node.js:** `v22.14+` or `v24+` recommended (required for native TypeScript execution of `server.ts` via `npm start`, alongside `tsx` for development)
- **Package Manager:** `npm` or `bun` (`bun.lock` is included in the repository)
- **Firebase Project:** Enabled with **Authentication (Google Sign-In provider)**, **Cloud Firestore**, and **Firebase Storage**
- **Google Cloud APIs:**
  - **Gemini API Key** (`GEMINI_API_KEY`) for `@google/genai` vision scanning and text triage
  - **Google Maps Platform API Key** (`VITE_GOOGLE_MAPS_API_KEY`) with **Maps JavaScript API** and **Geocoding API** enabled

### Step 1: Clone the Repository

```bash
git clone https://github.com/vashon275/Public_Grivance_and_Civic_issue_Report.git
cd Public_Grivance_and_Civic_issue_Report
```

### Step 2: Install Dependencies

Using `npm`:

```bash
npm install
```

Or using `bun`:

```bash
bun install
```

### Step 3: Configure Environment Variables

Copy `.env.example` to `.env` and populate your credentials (see [Environment Variables](#10-environment-variables)):

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

### Step 4: Configure Firebase & Security Rules

1. Update `firebase-applet-config.json` with your Firebase project configuration (`projectId`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`, `oAuthClientId`).
2. Deploy `firestore.rules` to your Cloud Firestore database via the Firebase Console or Firebase CLI (`firebase deploy --only firestore:rules`).
3. Configure **Firebase Storage** rules in the Firebase Console to permit authenticated verified users to upload JPG/PNG/WebP images (`<= 5 MB`) under `complaints/{complaintId}/{kind}/{fileName}`.
4. Enable **Google** as a sign-in provider in Firebase Authentication.
5. *(Optional)* Update `BOOTSTRAP_ADMIN_EMAIL` in `src/lib/firebase.ts` and `firestore.rules` to match your initial administrator's verified Google email, or create an `/admins/{uid}` marker document and seed initial `/departments/{deptId}` documents in Firestore.

### Step 5: Run in Development Mode

Starts the Express server with Vite HMR middleware on `http://localhost:3000`:

```bash
npm run dev
```

- Open `http://localhost:3000` for the public landing page.
- Open `http://localhost:3000/?autostart=1` to launch directly into the isolated **Demo Sandbox**.

### Step 6: Build and Run in Production

Compile the Vite frontend into `dist/` and serve the bundled application via Express:

```bash
npm run build
```

Start the production server:

```bash
# macOS / Linux
NODE_ENV=production npm start

# Windows PowerShell
$env:NODE_ENV="production"; npm start
```

> **Note:** `"start"` runs `node server.ts`, which requires Node.js `v22.18+` / `v24+` with native TypeScript type-stripping support (or execute `NODE_ENV=production npx tsx server.ts` on earlier Node versions).

### Step 7: Type Checking, Security Rules Linting, and Unit Tests

```bash
# TypeScript static type check
npm run lint

# Lint Firestore security rules with @firebase/eslint-plugin-security-rules
npx eslint firestore.rules

# Execute domain logic unit tests
npx tsx --test src/utils/civicLogic.test.ts
```

---

## 10. Environment Variables

Configure these variables in `.env` (never commit `.env` to version control; `.gitignore` ignores `.env*` except `.env.example`).

| Variable | Required | Scope | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Required for AI features | Server-only (`server.ts`) | `""` | Google Gemini API key used by `@google/genai` for `/api/ai/scan-image` and `/api/ai/triage`. |
| `VITE_GOOGLE_MAPS_API_KEY` | Required for Maps & Geocoding | Client (`App.tsx`) & Server (`server.ts`) | `""` | Google Maps Platform key enabling interactive Maps JS rendering (`APIProvider`) and server-side Geocoding API requests (`/api/geo/reverse`). |
| `APP_URL` | Optional | Hosting metadata (`.env.example`) | `""` | Public URL where the application is hosted (e.g., Cloud Run / deployment URL). |
| `PORT` | Optional | Server (`server.ts`) | `3000` | TCP port on which Express listens (binds to `0.0.0.0`). |
| `NODE_ENV` | Optional | Server (`server.ts`) | `development` | Set to `production` to serve static `dist/` assets instead of Vite dev middleware. |
| `DISABLE_HMR` | Optional | Vite (`vite.config.ts`) | `false` | Set to `true` to disable Vite HMR and file watching during automated edits. |

### Sample `.env` Template

```env
GEMINI_API_KEY="<YOUR_GEMINI_API_KEY>"
VITE_GOOGLE_MAPS_API_KEY="<YOUR_GOOGLE_MAPS_API_KEY>"
APP_URL="http://localhost:3000"
PORT=3000
```

### Firebase Client Configuration (`firebase-applet-config.json`)

Client Firebase identifiers are stored in `firebase-applet-config.json` (which contains public Firebase web app configuration, not private IAM credentials). Use placeholder values when provisioning a new environment:

```json
{
  "projectId": "<YOUR_FIREBASE_PROJECT_ID>",
  "appId": "<YOUR_FIREBASE_APP_ID>",
  "apiKey": "<YOUR_FIREBASE_WEB_API_KEY>",
  "authDomain": "<YOUR_PROJECT>.firebaseapp.com",
  "firestoreDatabaseId": "<YOUR_FIRESTORE_DATABASE_ID>",
  "storageBucket": "<YOUR_PROJECT>.firebasestorage.app",
  "messagingSenderId": "<YOUR_SENDER_ID>",
  "measurementId": "",
  "oAuthClientId": "<YOUR_GOOGLE_OAUTH_CLIENT_ID>",
  "recaptchaSiteKey": ""
}
```

---

## 11. API Documentation

The Express backend (`server.ts`) exposes **four REST endpoints** for health verification, Gemini AI processing, and Google Maps reverse geocoding. All complaint, department, user profile, event, and notification CRUD operations communicate directly with Cloud Firestore and Firebase Storage via `src/lib/civicService.ts`.

### 1. Health Check

- **Endpoint:** `GET /api/health`
- **Authentication:** None
- **Rate Limit:** None

**Response (`200 OK`):**

```json
{
  "ok": true
}
```

---

### 2. Multimodal Photo Issue Scanner

Inspects an uploaded civic photograph using Gemini Vision and returns structured complaint draft fields plus nearby duplicate evaluation.

- **Endpoint:** `POST /api/ai/scan-image`
- **Authentication:** None (accessible in both Live Portal and Demo Sandbox)
- **Rate Limit:** `12` requests per `60 seconds` per IP
- **JSON Body Limit:** `8 MB` (decoded image capped at `5 MB`)

**Request Body:**

```json
{
  "imageBase64": "<BASE64_OR_DATA_URI_IMAGE>",
  "mimeType": "image/jpeg",
  "lat": 37.7769,
  "lng": -122.4184,
  "nearbyComplaints": [
    {
      "complaintNumber": "CC-2026-000101",
      "title": "Deep asphalt pothole beside Elmwood bus lane",
      "category": "road_damage",
      "status": "in_progress",
      "distanceMeters": 42,
      "description": "Cracked pothole approximately 45 cm wide near the curb..."
    }
  ]
}
```

| Field | Type | Required | Constraints |
| :--- | :--- | :--- | :--- |
| `imageBase64` | `string` | Yes | `100` to `7,000,000` chars; decoded size `<= 5 MB` |
| `mimeType` | `enum` | Yes | `image/jpeg`, `image/png`, or `image/webp` |
| `lat` | `number` | No | Finite number `-90` to `90` |
| `lng` | `number` | No | Finite number `-180` to `180` |
| `nearbyComplaints` | `array` | No | Max `8` items; `distanceMeters` `0..50000`, `description` max `300` chars |

**Response (`200 OK`):**

```json
{
  "detectedIssue": true,
  "title": "Deep asphalt pothole near curb lane",
  "description": "A large sunken pothole with fractured asphalt edges is visible along the roadway shoulder near the bus stop.",
  "suggestedCategory": "road_damage",
  "suggestedPriority": "high",
  "suggestedDepartmentCode": "PWD",
  "rationale": "Visible pavement cavity poses a tire and cyclist hazard in an active traffic lane.",
  "safetyFlag": true,
  "confidence": 0.92,
  "duplicateAssessment": {
    "isLikelyDuplicate": true,
    "duplicateNumber": "CC-2026-000101",
    "confidence": 0.84,
    "reason": "Matches an active road_damage report 42m away describing the same roadway defect."
  }
}
```

**Error Codes:** `400` (invalid MIME/payload or `> 5 MB`), `429` (IP rate limit or Gemini quota exhausted), `502` (rejected Gemini API key or upstream failure), `503` (`GEMINI_API_KEY` not configured).

---

### 3. Text-Based Complaint Triage & Duplicate Check

Analyzes complaint text, coordinates, and nearby candidate pins to suggest category, priority, department code, safety escalation, and duplicate likelihood.

- **Endpoint:** `POST /api/ai/triage`
- **Authentication:** **Required** (`Authorization: Bearer <Firebase_ID_Token>` verified via Identity Toolkit `accounts:lookup`)
- **Rate Limit:** `20` requests per `60 seconds` per IP
- **JSON Body Limit:** `1 MB`

**Request Headers:**

```http
Content-Type: application/json
Authorization: Bearer <FIREBASE_ID_TOKEN>
```

**Request Body:**

```json
{
  "title": "Pressurized water leak bubbling through street seam",
  "description": "Steady clear water has been pooling out of the asphalt seam outside 118 Cedar Road since 6 AM.",
  "selectedCategory": "water_leakage",
  "lat": 37.7791,
  "lng": -122.4142,
  "nearbyComplaints": []
}
```

| Field | Type | Required | Constraints |
| :--- | :--- | :--- | :--- |
| `title` | `string` | Yes | Trimmed `3` to `120` chars |
| `description` | `string` | Yes | Trimmed `10` to `2000` chars |
| `selectedCategory` | `enum` | No | `road_damage`, `garbage_collection`, `water_leakage`, `drainage`, `streetlights`, `damaged_footpaths`, `other` |
| `lat` | `number` | Yes | Finite number `-90` to `90` |
| `lng` | `number` | Yes | Finite number `-180` to `180` |
| `nearbyComplaints` | `array` | No | Max `8` items |

**Response (`200 OK`):**

```json
{
  "suggestedCategory": "water_leakage",
  "suggestedPriority": "critical",
  "suggestedDepartmentCode": "WDS",
  "rationale": "Pressurized seepage through roadway pavement indicates a potential water main break requiring urgent inspection.",
  "safetyFlag": true,
  "duplicateAssessment": {
    "isLikelyDuplicate": false,
    "duplicateNumber": "",
    "confidence": 0.05,
    "reason": "No matching active complaints were provided within 350 meters."
  }
}
```

**Error Codes:** `400` (invalid schema), `401` (missing, malformed, or expired Firebase token), `429` (rate limit or Gemini quota), `502` (auth verifier unreachable or Gemini error), `503` (missing `GEMINI_API_KEY` or Firebase Web API key).

---

### 4. Reverse Geocoding Proxy

Server-side proxy to Google Maps Geocoding REST API to resolve coordinates into a formatted street address without client-side CORS issues.

- **Endpoint:** `POST /api/geo/reverse`
- **Authentication:** None
- **Rate Limit:** `30` requests per `60 seconds` per IP

**Request Body:**

```json
{
  "lat": 37.7755,
  "lng": -122.4194
}
```

**Response (`200 OK`):**

```json
{
  "address": "1355 Market St, San Francisco, CA 94103, USA",
  "status": "OK"
}
```

**Error Codes:** `400` (invalid coordinates), `429` (local rate limit or Google Maps `OVER_QUERY_LIMIT` / `RESOURCE_EXHAUSTED`), `502` (upstream geocoding failure), `503` (`VITE_GOOGLE_MAPS_API_KEY` not configured).

---

## 12. AI/ML Architecture

CivicConnect integrates **Google Gemini (`@google/genai`)** server-side via the Interactions API (`ai.interactions.create`) configured with `model: 'gemini-helium'`, `store: false` (ephemeral, non-stored inference), and strict JSON-schema structured outputs (`response_format: { type: 'text', mime_type: 'application/json', schema: ... }`).

### Processing Pipeline

1. **Client-Side Spatial Pre-Filtering (`src/utils/civicLogic.ts`):**
   - `findNearbyComplaints()` computes Haversine distances (`haversineDistanceMeters`) between the draft coordinates and all non-rejected `issuePins` (Live) or `sandboxComplaints` (Sandbox).
   - Up to `5` closest reports within `350 meters` are packaged as `nearbyComplaints` context.
2. **Client-Side Image Optimization (`src/lib/civicService.ts`):**
   - Before calling `/api/ai/scan-image`, `fileToOptimizedBase64()` loads the selected photograph onto an offscreen HTML5 `<canvas>`, scales the longest side down to `1280px` while preserving aspect ratio, and re-encodes as `image/jpeg` at `0.85` quality.
3. **Multimodal Vision Scanner (`/api/ai/scan-image`):**
   - Instructed as a *municipal field-inspection vision analyst* to examine only visible evidence without fabricating damage.
   - Outputs `detectedIssue`, 5–10 word `title`, 2–3 sentence `description`, `suggestedCategory`, `suggestedPriority`, `suggestedDepartmentCode` (`PWD`, `SAN`, `WDS`, `ELC`, `GEN`), `rationale`, `safetyFlag`, `confidence` (`0..1`), and `duplicateAssessment`.
   - When `detectedIssue` is `true`, `ComplaintForm.tsx` immediately auto-fills the form fields and displays any public-safety or duplicate warning banners.
4. **Authenticated Text Triage (`/api/ai/triage`):**
   - Instructed as a *municipal 311 civic triage analyst*.
   - Maps citizen title, description, selected category, and `nearbyComplaints` into canonical category, priority, department routing, `safetyFlag`, and duplicate confidence.
   - **Safety Escalation:** Hazards involving live wires, open manholes, pressurized main breaks, deep roadway cavities, dark crosswalks, or blocked emergency lanes trigger `safetyFlag: true` and `high`/`critical` priority recommendations.
5. **Demo Sandbox Deterministic Fallback (`src/components/ComplaintForm.tsx`):**
   - Because `/api/ai/triage` requires a verified Firebase ID token, clicking **Analyze Report** in Demo Sandbox mode executes an in-browser keyword-matching heuristic (`ComplaintForm.tsx`) coupled with the 350m Haversine proximity check (`suggestDefaultDepartmentCode`). Image scanning still calls `/api/ai/scan-image` if `GEMINI_API_KEY` is configured on the server.

---

## 13. Screenshots

Place application screenshots under `docs/screenshots/` and link them below once captured from a running instance.

| View | Role / Mode | Description | Placeholder Path |
| :--- | :--- | :--- | :--- |
| **Public Landing Page** | Unauthenticated | Split hero banner, 4-step reporting workflow, and portal entry controls | `docs/screenshots/landing-view.png` *(Pending)* |
| **Photo-First Complaint Form** | Citizen | Step 1 AI vision photo scanner auto-filling complaint draft + 350m map picker | `docs/screenshots/complaint-form-ai-scan.png` *(Pending)* |
| **Admin Operations & Analytics** | Admin | KPI strip, Recharts category/status/priority charts, and citywide complaint queue | `docs/screenshots/admin-analytics-dashboard.png` *(Pending)* |
| **Citywide Interactive Map** | Citizen / Admin / Officer | Google Maps pin view color-coded by complaint lifecycle status | `docs/screenshots/civic-map-pins.png` *(Pending)* |
| **Complaint Detail & Timeline** | Admin / Officer | Slide-over inspection drawer with AI assessment, photos, assignment form, and immutable timeline | `docs/screenshots/complaint-detail-drawer.png` *(Pending)* |
| **Department Officer Queue** | Department Officer | Scoped field queue and resolution upload workflow | `docs/screenshots/officer-field-resolution.png` *(Pending)* |

---

## 14. Security

CivicConnect enforces defense-in-depth across Firestore security rules, backend API middleware, and client-side sanitization (aligned with `security_spec.md` and linted via `@firebase/eslint-plugin-security-rules`).

### Authentication & Authorization

- **Verified Google Sign-In:** Live operations require Firebase Auth with `request.auth.token.email_verified == true` checked in `firestore.rules`.
- **Identity & PII Isolation:** Contact metadata (`email`, `phone`, `ward`) is stored exclusively in `/usersPrivate/{uid}` (readable only by the owner or verified Admins) and never copied into `/userProfiles`, `/complaints`, `/issuePins`, or `/notifications`.
- **Role Integrity & Privilege Escalation Prevention:** New `userProfiles` documents created by regular users are locked by Firestore rules to `role == 'citizen'`, `departmentId == ''`, and `active == true`. Only verified Admins can assign `officer` or `admin` roles or create `/admins/{uid}` marker documents.
- **Server Token Verification:** `POST /api/ai/triage` enforces `requireFirebaseAuth`, validating the Bearer JWT against Google Identity Toolkit (`accounts:lookup`) before invoking Gemini.

### Data Integrity & Input Validation

- **Global Default-Deny Rule:** `firestore.rules` starts with `match /{document=**} { allow read, write: if false; }`.
- **Strict Field Whitelisting (`hasOnly` / `affectedKeys().hasOnly`):** All Firestore `create` and `update` rules reject undeclared fields ("shadow ghost fields") and enforce exact types, regex patterns (`^CC-[0-9]{4}-[0-9]{6}$`), coordinate bounds (`-90..90`, `-180..180`), and character limits synchronized with `firebase-blueprint.json` and `BLUEPRINT_LIMITS`.
- **Server Timestamp Integrity:** Creation and mutation timestamps in Firestore rules require `request.time`, preventing client-side timestamp backdating.
- **Immutable Audit Logs & Terminal Locking:** `complaints/{id}/events/{eventId}` enforces `allow update, delete: if false;` and checks parent complaint existence via `exists()` / `get()`. Officers cannot mutate complaints after `status` reaches `resolved` or `rejected`.
- **Zod Backend Schemas & File Limits:** Express endpoints validate payloads with Zod (`TriageRequestSchema`, `ScanImageSchema`, `ReverseGeoSchema`), rejecting unsupported image MIME types or images exceeding `5 MB`.

### Client, Network & Export Protections

- **XSS & URL Safety:** `isSafeHttpUrl()` in `civicLogic.ts` blocks `javascript:` and `data:` URIs when rendering uploaded photos in `ComplaintDetailDrawer.tsx`, and images render with `referrerPolicy="no-referrer"`.
- **CSV Formula Injection Protection:** `escapeCsvCell()` prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` before quoting.
- **HTTP Hardening & Rate Limiting:** Express disables `X-Powered-By`, sets `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`, caps request bodies (`1 MB` default, `8 MB` for `/api/ai/scan-image`), and applies per-IP sliding-window rate limits (`12/min` scan, `20/min` triage, `30/min` geocoding).

### Security Notes & Operational Considerations

- **Publicly Accessible Utility Routes:** `POST /api/ai/scan-image` and `POST /api/geo/reverse` are intentionally unauthenticated so the Demo Sandbox can showcase photo scanning and reverse geocoding; both are protected by per-IP rate limits and Zod validation.
- **Maps Browser Key Scope:** `VITE_GOOGLE_MAPS_API_KEY` is intentionally exposed to the client bundle for `@vis.gl/react-google-maps` and should be restricted in Google Cloud Console via HTTP referrer restrictions.
- **Firebase Storage Rules:** No `storage.rules` file is currently committed in the repository; Storage access rules must be configured directly in the Firebase Console.

---

## 15. Future Enhancements

The following capabilities are **planned improvements** and are **not yet implemented** in the current codebase:

- **Committed Storage Rules & Firebase IaC:** Add `storage.rules` and `firebase.json` to version control for reproducible CLI deployment of Firestore rules, indexes, and Storage security policies.
- **Unified Admin Marker Synchronization:** Automatically synchronize `/admins/{uid}` marker documents (or migrate to Firebase Custom Claims via Cloud Functions / Admin SDK) when promoting a user to `admin` from the `Users & Roles` dashboard.
- **Configurable Bootstrap Admin:** Replace the hardcoded `BOOTSTRAP_ADMIN_EMAIL` literal in `src/lib/firebase.ts` and `firestore.rules` with environment/claim-based provisioning.
- **Distributed Rate Limiting & App Check:** Replace the in-memory `rateBuckets` Map in `server.ts` with Redis/Upstash-backed rate limiting for multi-instance deployments, and integrate Firebase App Check to protect unauthenticated `/api/ai/scan-image` and `/api/geo/reverse` endpoints.
- **Automated SLA Monitoring:** Leverage `Department.slaHours` (already stored in the schema) to compute countdown timers, SLA breach alerts, and overdue escalation queues.
- **Automated Rules Emulator & API Integration Tests:** Add Firebase Emulator test suites executing all 12 "Dirty Dozen" attack payloads defined in `security_spec.md`, plus automated Supertest/Playwright end-to-end checks.
- **Citizen Engagement & Localization:** Support citizen confirmation/reopen requests on resolved tickets, email/push notifications beyond in-app alerts, and multi-language i18n support.

---

## 16. Contribution Guidelines

Contributions are welcome for bug fixes, security hardening, test coverage, and planned enhancements.

1. **Fork & Branch:** Fork the repository and create a feature or fix branch from `main` (e.g., `feat/sla-countdown` or `fix/map-marker-filter`).
2. **Preserve Schema & Security Alignment:** Whenever modifying complaint fields, limits, or statuses, keep `firebase-blueprint.json`, `firestore.rules`, `src/types/civic.ts`, and `src/utils/civicLogic.ts` synchronized.
3. **Never Commit Secrets:** Do not commit `.env`, service account JSON credentials, or private API keys.
4. **Run Verification Checks Before Opening a PR:**
   ```bash
   npm run lint
   npx eslint firestore.rules
   npx tsx --test src/utils/civicLogic.test.ts
   npm run build
   ```
5. **Submit a Pull Request:** Describe the architectural impact, verification steps performed, and any Firestore rule or environment variable changes required.

---

## 17. License

No `LICENSE` file is currently present in this repository, and `package.json` does not declare a license identifier. All rights remain reserved by the repository author until an explicit open-source license (such as **MIT** or **Apache-2.0**) is added to the repository root.

---

## 18. Author Information

- **Repository Maintainer:** `vashon275` ([GitHub Profile](https://github.com/vashon275))
- **Author Name:** `[Full Name Placeholder]`
- **Role / Title:** `[Software Engineer / Full-Stack Developer Placeholder]`
- **Portfolio / LinkedIn:** `[Portfolio or LinkedIn URL Placeholder]`
- **Contact:** `[Contact Email Placeholder]`
