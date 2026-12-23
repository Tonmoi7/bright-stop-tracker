# Bright Stop Tracker

Project: Bright Stop Tracker – Real-Time Student & School Bus Tracking System

Act as a senior full-stack developer, UI/UX designer, system architect, and mobile application developer.

Build a production-ready, secure, modern, and responsive School Bus Tracking Platform that allows parents to track their children's school buses in real time.

The primary objective is to ensure student safety, improve communication between schools and parents, and provide complete transportation management.

1. Main Concept

Develop a centralized platform with four different user roles:

Super Admin – Platform management.

School Admin – Manages school transportation.

Bus Driver – Shares live GPS location and manages student boarding.

Parent – Tracks their registered child and receives notifications.

Every student must have an individual profile linked to:

Their parent or guardian.

Their assigned school bus.

Their assigned bus route.

Their boarding and dropping points.

Parents should ONLY be able to track their own registered children and their assigned buses.

2. Parent Application

Create a beautiful, mobile-first parent dashboard.

A. Live Bus Tracking

Display the assigned school bus on an interactive Google Maps or Mapbox map.

Show the bus's real-time GPS location.

Display the route from the current bus location to the student's pickup point.

Show the bus's direction and movement.

Display estimated arrival time (ETA).

Show the distance between the bus and the student's pickup location.

Display bus speed and last location update.

Automatically refresh location every 3–5 seconds when active.

Display the bus's current status:

Not Started

On Route

Approaching Pickup Point

Student Picked Up

Approaching School

Reached School

Returning Home

Trip Completed

B. Individual Student Tracking

Each parent must be able to track their registered child individually.

Display:

Student photograph.

Student name.

Class and section.

Student ID.

School name.

Bus number.

Driver name and contact.

Pickup and drop-off location.

Current boarding status.

If a parent has multiple children, provide a student selector.

C. Real-Time Notifications

Send push notifications, SMS, or WhatsApp notifications for important events.

Notifications should include:

Bus started its journey.

Bus is approaching the pickup point (5–10 minutes before arrival).

Child successfully boarded the bus.

Child did not board the bus.

Bus reached school.

Child was dropped at school.

Bus started the return journey.

Bus is approaching the home drop-off point.

Child successfully left the bus.

Bus delayed due to traffic or technical issues.

Emergency alert from the driver or school.

D. Parent Dashboard

Display a dashboard containing:

Welcome message.

Student profile.

Live bus tracking map.

Estimated arrival time.

Current bus status.

Next pickup/drop-off time.

Notification history.

Driver contact information.

School contact information.

Emergency contact button.

3. Driver Application

Create a separate, simple, mobile-friendly driver dashboard.

Features

Secure driver login.

Assigned bus and route information.

Start Trip button.

End Trip button.

Automatic GPS tracking when a trip is active.

Background location sharing with appropriate permissions.

Display assigned student list.

Display pickup and drop-off points.

Navigate to the next pickup point.

Mark student as Boarded.

Mark student as Dropped Off.

Report absent students.

Send delay notifications.

Emergency SOS button.

Student Boarding Verification

Implement a secure boarding verification system.

Every student should have a unique QR code or student ID.

When the student boards:

Driver scans the student's QR code.

System verifies the student's identity and assigned bus.

Boarding status changes to Boarded.

Parents receive an instant notification.

Event is recorded with date and time.

Repeat the process when the student leaves the bus.

Provide a manual verification option for cases where QR scanning is unavailable.

4. School Admin Dashboard

Create a comprehensive school transportation management dashboard.

Student Management

Add, edit, and delete student records.

Upload student photographs.

Assign students to buses.

Assign pickup and drop-off points.

Link multiple parent/guardian accounts.

Manage student attendance.

Bus Management

Add and manage buses.

Bus registration number.

Bus capacity.

Bus model and details.

Assign drivers and attendants.

Assign routes.

Monitor live bus locations.

Route Management

Create bus routes using an interactive map.

Add multiple pickup and drop-off stops.

Define stop sequence.

Set estimated arrival times.

Assign students to specific stops.

Calculate route distances.

Optimize routes where possible.

Driver Management

Register drivers.

Upload driver photographs.

Store driving licence information and expiry dates.

Assign buses and routes.

Monitor driver activity.

Monitoring Dashboard

Show:

Total students.

Total buses.

Active drivers.

Buses currently on route.

Students boarded.

Students absent.

Completed trips.

Emergency alerts.

5. Super Admin Dashboard

Create a platform-level administration panel.

Features:

Register and manage multiple schools.

Manage school administrators.

Monitor all registered schools.

Manage subscriptions and billing.

View platform-wide statistics.

Manage system settings.

Manage support requests.

Monitor platform activity and audit logs.

6. Real-Time GPS Tracking System

Implement a reliable live tracking architecture.

Technology requirements:

GPS from the driver's smartphone.

Real-time location updates.

WebSocket or Firebase Realtime Database.

Google Maps API or Mapbox.

Background GPS tracking.

Geofencing around school and pickup/drop-off locations.

Automatic trip status updates.

Location data should include:

Latitude.

Longitude.

Speed.

Heading.

Timestamp.

Bus ID.

Trip ID.

The system should detect when a bus enters a defined geofence and automatically trigger relevant events.

Important: GPS tracking must operate only during authorized school transportation trips, with transparent consent and appropriate device permissions.

7. Technology Stack

Use a modern, scalable architecture.

Frontend:

React.js or Next.js.

TypeScript.

Tailwind CSS.

Responsive design.

Google Maps API.

Mobile application:

Flutter or React Native.

Android and iOS support.

Background GPS tracking.

Push notifications.

QR code scanning.

Backend:

Node.js.

Express.js or NestJS.

REST APIs.

WebSockets.

Database:

PostgreSQL.

Prisma ORM.

Firebase Realtime Database for live location updates if needed.

Authentication:

JWT.

Role-based access control.

Secure password hashing.

OTP-based parent verification.

Notifications:

Firebase Cloud Messaging.

SMS gateway.

WhatsApp Business API integration where available.

8. UI/UX Design Requirements

Create a modern, premium, clean interface.

Design inspiration:

Google Maps.

Uber.

Modern school management platforms.

Design requirements:

Mobile-first design.

Blue and white primary color palette.

Clear typography.

Rounded cards.

Interactive maps.

Real-time status indicators.

Easy-to-understand icons.

Simple navigation.

Dark mode support.

Parent application navigation:

Home

Live Tracking

My Children

Notifications

Profile

Driver application navigation:

Dashboard

My Route

Students

Trip History

Profile

School admin navigation:

Dashboard

Students

Buses

Drivers

Routes

Live Monitoring

Reports

Settings

9. Security and Student Privacy

Student safety and privacy are the highest priorities.

Implement:

Strict role-based access control.

Parents can only access their own children's information.

Parents cannot track unrelated buses or students.

Encrypted communication using HTTPS.

Secure authentication and session management.

No public access to GPS coordinates.

Audit logs for sensitive actions.

Restricted access to student records.

Consent-based location tracking.

Automatic termination of GPS sharing after trip completion.

Secure storage of student information.

Configurable data retention policies.

Protection against unauthorized API access.

Follow applicable Indian data protection requirements, including the Digital Personal Data Protection Act and applicable rules.

10. Additional Advanced Features

Include the following features:

Multiple children under one parent account.

Multiple guardians for one student.

Multiple schools under one platform.

Live traffic-based ETA.

Route deviation alerts.

Overspeeding alerts.

Emergency SOS.

Driver attendance.

Bus maintenance records.

Daily trip reports.

Monthly transportation reports.

Student boarding history.

Parent feedback and complaints.

School announcements.

Offline mode for drivers with queued boarding events.

Automatic notification when GPS stops updating.

11. Important Business Requirements

Design this as a SaaS-based school transportation platform.

Support:

Multiple schools.

Subscription plans.

Monthly and annual billing.

Different pricing based on student count.

Free trial for schools.

School-specific branding.

Individual school dashboards.

12. Deliverables

Build the application in phases.

Phase 1: UI/UX and functional prototype.
Phase 2: Authentication and user management.
Phase 3: Student, bus, driver, and route management.
Phase 4: Live GPS tracking.
Phase 5: Boarding and dropping verification.
Phase 6: Parent notifications.
Phase 7: School admin and super admin dashboards.
Phase 8: Security testing and deployment.

Do not create only a static UI prototype.

Build actual functional modules with a properly structured database, backend APIs, authentication, authorization, and real-time communication.

If an external service requires API keys, provide clear configuration instructions and environment variable placeholders.

Start by creating the complete application architecture, database schema, user flows, and responsive UI. Then implement each module systematically.

The final product should be a reliable, scalable, secure, production-ready School Bus Live Tracking and Student Safety Management System.

## Development

You need Node.js and npm. Install dependencies and start the development server:

```sh
git clone <repository-url>
cd bright-stop-tracker
npm install
npm run dev
```

On Windows PowerShell, copy the environment template with `Copy-Item .env.example .env`.
Populate `.env` with the Supabase project URL and publishable key before using authentication. Configure the Supabase Auth URL allowlist to include `http://localhost:5173/auth/callback` and the production app's `/auth/callback` URL. Enable Google as an Auth provider; its Google Cloud authorized redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`.

The application uses its native Supabase client in `src/lib/supabase-client.ts` with the Supabase browser client's standard persistent storage. The former generated client and preview-auth adapter remain in the repository but are no longer imported by application code. They are generated files and must be removed or regenerated through the Lovable editor; do not edit them directly. The generated Lovable auth adapter also keeps `@lovable.dev/cloud-auth-js` in the dependency manifest until that adapter is removed.

## GitHub Pages frontend and Vercel server

The GitHub Pages build is a client-rendered SPA at `https://tonmoi7.github.io/bright-stop-tracker/`. Authenticated TanStack server-function calls are sent to a separately deployed Vercel server. The server allows only the configured `APP_ORIGIN` and keeps CSRF validation enabled; database admin and WhatsApp credentials remain on Vercel.

Before deploying:

1. Connect this repository to a Vercel project. Keep its build command as `npm run build`; the Nitro Vercel preset emits the server/API deployment.
2. Set `APP_ORIGIN` in Vercel to the exact GitHub Pages origin, `https://tonmoi7.github.io` (no repository path or trailing slash). Configure the server-only Supabase service-role and WhatsApp variables there as required.
3. Add these GitHub Actions repository variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_API_BASE_URL` (the Vercel API origin, with no path). Add `VITE_GOOGLE_MAPS_API_KEY` if maps are enabled.
4. Enable GitHub Pages with **GitHub Actions** as the deployment source. The workflow at `.github/workflows/pages.yml` publishes the static build. `npm run build:pages` requires the three core variables above.
5. In Supabase Auth URL configuration, allow `http://localhost:5173/auth/callback` and `https://tonmoi7.github.io/bright-stop-tracker/auth/callback`. Enable/configure Google OAuth and set its provider callback to `https://<project-ref>.supabase.co/auth/v1/callback`.

The PWA caches only its static shell/assets; it never caches Supabase responses, server-function calls, student records, or GPS coordinates. A browser PWA cannot reliably share location in the background after it is suspended or closed. Drivers must keep the app open during a trip; reliable background GPS requires a separately built and signed native application.

These deployment steps are configuration instructions, not proof of a live deployment. The new Supabase project still needs the required application tables, RLS policies, and role data provisioned by its owner; this repository does not create or migrate them automatically.

Server-only keys (including `SUPABASE_SERVICE_ROLE_KEY` and the WhatsApp credentials) must never be exposed to browser code. Configure them in the deployment environment.
