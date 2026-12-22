# EV Charging & Smart Parking Management System
Software Engineering (BACSE204) project. Plain HTML, CSS and JavaScript; no server.

## Run
Open `index.html` in a browser. After editing anything in `src/`, run `python build.py`.

## Demo accounts (password Demo@123)
driver@demo.in, attendant@demo.in, admin@demo.in, tech@demo.in

## Code layout
| File | Contents |
|---|---|
| src/rules.js | Business rules and penalty calculations |
| src/data.js | Data model (20 entities) and sample data |
| src/services.js | All operations: booking, gate, charging, billing |
| src/ui.js, styles.css | Shared components and visual design |
| src/auth.js | Sign-in, CAPTCHA, registration |
| src/driver.js | Driver screens |
| src/staff.js | Attendant, admin and technician screens |
| src/project.js | Feature register, 18 test cases, data model view |
| src/main.js | Navigation and event handling |

## Limitations
Data is stored in each browser (localStorage), so two devices do not share it.
Sign-in security, payments, OTP, RFID, ANPR and chargers are simulated.

## Future expansion
Move `services.js` and `rules.js` behind a server API and replace localStorage with a database.
