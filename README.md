web development course project for HU Van service

-[ERD link](https://dbdiagram.io/d/HU_Van-6a9f7ea3ff72c756bc01cac2)

## Run the whole app (backend + frontend)

You need Node.js (LTS) and MySQL 8.0.16 or newer.

### 1. Database (once)

In MySQL (Workbench or the `mysql` command line), as root:

    CREATE DATABASE routeready;
    CREATE USER 'routeready'@'localhost' IDENTIFIED BY 'password';
    GRANT ALL ON routeready.* TO 'routeready'@'localhost';

### 2. Backend

    cd backend
    npm install
    cp .env.example .env

Edit `backend/.env`: set the MySQL user and password, and replace the two secrets.
Make each one with this command (run it twice, one value each):

    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

Then build the tables and the fake data, and start the API:

    npm run db:fresh      # WARNING: deletes all tables and rebuilds them
    npm run dev           # http://localhost:3000

API documentation (try every endpoint in the browser): http://localhost:3000/api/docs

### 3. Frontend (second terminal)

    cd frontend
    npm install
    cp .env.example .env  # VITE_USE_MOCK=false uses the real backend
    npm run dev           # http://localhost:5173

Set `VITE_USE_MOCK=true` in `frontend/.env` to use fake data without a backend.

### Test logins (password `Dev12345` for all)

| Phone | Who |
|---|---|
| 03000000001 | Hamid Head (head and captain) |
| 03000000002 | Imran Captain |
| 03000000003 | Bilal Captain (licence expires in 40 days, on leave tomorrow) |
| 03110000001 ... 03110000015 | Student 01 ... Student 15 |
| 03110000016 | Student 16 (first login: must change password and set location) |

New people are added by the head (contract section 7, `/api/admin/users`) with a temporary
password; at first login they change it and set their home location.

Demo flow: log in as the head, pick tomorrow, shift A, Generate, then Publish.
Log in as Student 01 to see the assigned van, and as Imran Captain to see the trip.

## How planning works (backend/src/services)

- **Riders** for a date and shift: each student's weekly schedule, overridden by their
  ride changes for that date (cancel, change shift, extra ride).
- **Captains** who can drive: documents verified, licence valid on that date, an active
  van, not on leave, not marked unavailable for that shift. The head drives last.
- **Vans**: as few as needed. Students are grouped by direction from campus (a "sweep"
  around the campus), so neighbours share a van, and each group goes to the captain
  living closest to it. If there are not enough seats, students who registered first
  keep theirs; the rest are listed as unplaced.
- **Stop order and times**: nearest-neighbour route from campus (reversed for pickups,
  so the van ends at campus). Times use straight-line distance x 1.35 at 25 km/h, plus
  2 minutes per stop; pickups aim to arrive 5 minutes before the shift.
- **Changes after publishing**: a cancelled student's stop is skipped and the captain is
  told. A new rider gets the free seat with the smallest detour; the student, captain and
  anyone whose time moved by 3+ minutes get an inbox message. With no free seat the head
  is told.
