# Project To-Do List

## 1. Development & Bug Fixes
- [ ] **Deploy app to a remote host**
  - *Issue:* LinkedIn sync currently fails because the app is running on `localhost`.
  - *Action:* Move the application to a remote host to enable LinkedIn synchronization.
- [ ] **Extend level threshold editing**
  - *Issue:* Changing level thresholds is currently only implemented for the first 10 levels.
  - *Action:* Expand threshold configuration to support all levels beyond level 10.
- [ ] **Remove debug account from the main menu**
  - *Note:* Quick fix; clean up UI before testing.

## 2. Testing & Volunteer Accounts
Verify login and core functionality using the following test accounts:

| Status | Invite / Access Code | Volunteer Name | Notes |
| :---: | :--- | :--- | :--- |
| [ ] | `3XJH7-B6S3Z` | Ana Ionescu | |
| [ ] | `72SKT-GU2DA` | Mihai Popa | |
| [ ] | `6DH2K-9V8QF` | Elena Dumitru | |
| [ ] | `9X954-R7U4X` | Andrei Stan | |
| [ ] | `TRPYB-6ZHFT` | Ioana Marin | |
| [ ] | `CTNGS-TGLQF` | Tudor Test | |

## 3. Deployment & Documentation
- [ ] **Pull latest changes and re-import database**
  ```bash
  git pull origin main
  npm run db:import -- --replace
  ```
- [ ] **Update the `README.md` file**
  - Document the remote host requirements for LinkedIn sync, level threshold behavior, and database import instructions.
