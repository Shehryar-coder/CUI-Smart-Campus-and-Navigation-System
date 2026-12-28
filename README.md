# CUIsmartCampus for CUI Islamabad · SQLite edition

## Run on Windows

1. Extract the ZIP into a new writable folder. Leave the old project separate.
2. In VS Code choose File → Open Folder and select CUIsmartCampus, where package.json is located.
3. Open Terminal → New Terminal. Choose Command Prompt. Use Node.js 24 with npm.
4. Run these commands one at a time.

    npm install
    npm start

5. Wait for CUIsmartCampus ready and open http://localhost:3000. Keep the terminal running. Stop with Ctrl+C. On future launches just run npm start. Refresh your browser after frontend edits. Restart the server after backend edits.

No database installer, SQL commands, XAMPP, Workbench or Docker required. Internet is needed to install dependencies. If PowerShell blocks npm.ps1, use Command Prompt or npm.cmd instead of npm.

## First launch and storage

Startup creates database/smartcampus.db and a private .env file. Sign in as admin@campus.local using ADMIN_PASSWORD from that file. Change the password in Account after login. Editing .env later does not change database passwords. Keep .env and the database private. To back up, stop the app and copy the entire database folder and .env to a secure location. Use one local server process. SQLite serializes writes.

This edition starts with the bundled faculty, example academic records and route network. It does not import accounts or reviews from other installations. The original database is untouched.

## How the source fits together

- Start at public/index.html. It loads public/app.js as a native JavaScript module. Hash links choose screens without reloading the browser or calling a bundler.
- public/core.js manages safe HTML output, shared public data, Fetch API requests, sign-in, registration and account changes. Each tab stores its own token. The server checks that token against the account version.
- public/calculators.js reads input on each change, validates numeric limits and updates the output. The calculations never require login.
- public/teachers.js filters teachers, matches reviews to offerings and draws native rating meters. The eight values are teaching, organization, assessment clarity, grading, attendance, punctuality, communication and overall experience.
- public/map.js draws building outlines, paths and selected points with SVG. It requests directions from route.js through the API. public/admin.js builds typed forms from allowed fields and linked records.
- public/style.css defines the responsive layout, keyboard focus indicators and black and green palette. The local artwork and font are static assets. Font licensing is in public/font-license.txt.
- server.js validates requests, checks roles, filters public fields and handles transactions. db.js defines the relational schema and seeds SQLite. route.js implements Dijkstra's shortest path algorithm.
- verify.js starts an isolated server and test.js checks the API. npm test runs both in sequence.

JSON files use strict JSON syntax, which does not allow comments. package.json lists the two npm commands and server dependencies. package-lock.json pins their versions. seed.json stores compact arrays of teachers [name, department ID, profile], locations [ID, name, category, x, y], edges [start, end, metres, type] and building polygons under build. The mappings are explained in db.js.

## Reusing the previous SQLite edition

For an existing installation, stop both apps and back up the original first. Before starting this copy, copy the entire database folder and private .env from your earlier SQLite project into this folder. The filename database/smartcampus.db stays the same. Do not overwrite a new database containing records you need. Skip this step to start fresh.

## Using the app

All student tools are public except posting reviews. Students can register with an email and password. Registration does not verify university affiliation. Reviews show no account details to readers. Administrators can see the underlying links. One review is allowed for each account and offering, including hidden reviews. An offering uniquely identifies teacher, course and semester.

Administrators can manage records under Admin. Change review status to hidden or published. Manage departments, courses, teachers and semesters before linking them in offerings. Remove dependent records before deleting referenced rows. In programs the three percentage coefficients must total 100. The aggregate is the weighted sum of the three percentage scores. Internal marks use editable sample weights of 15, 10 and 25. Confirm policies with the department before official use. GPA inputs use grade points on a 4.0 scale. Target GPA rounds upward to hundredths.

## Data and limitations

36 names and profile links come from CUI Islamabad directories for [Computer Science](https://ww2.comsats.edu.pk/cs/faculty.aspx), [Mathematics](https://ww2.comsats.edu.pk/math/faculty.aspx) and [Electrical Engineering](https://ww2.comsats.edu.pk/ee/faculty.aspx). Courses, teaching assignments, programs and weights are examples. No fictional feedback is attributed to real people. The home illustration is decorative.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The geographic portion of seed.json is distributed under ODbL 1.0. [Source extract](https://api.openstreetmap.org/api/0.6/map?bbox=73.152,33.647,73.164,33.657). Building outlines are a static background. Locations use local metres rounded from x = (longitude − 73.15) × 92500 and y = (33.657 − latitude) × 111100. Set category to junction for internal nodes. Other categories appear as options. Connect each new node with edges. Distances are in metres. Use kind steps for stairways. Use neutral instructions on two-way links or separate one-way links for directional instructions.

The extract uses the largest connected campus walking network, including paths and service roads. Building centroids or mapped points connect to the nearest graph vertex by an estimated straight segment. These are not surveyed entrances. Some indoor points overlap. The route estimates outdoor distance at 75 metres per minute. There is no indoor floor routing. Avoid stairs excludes known steps, without certifying wheelchair access. From Gate 1, no such route was found to the library, Academic Block II or Computer Lab 10. Only enter verified accessibility information following a site inspection.

## Verification

Run npm test to start a temporary local server and disposable SQLite database. Tests cover campus routing, authentication, roles, invalid submissions, privacy, duplicate reviews, moderation, account changes and token invalidation. The test runner cleans up its own database. Use npm test instead of invoking test.js directly.

## Homepage photograph

The homepage uses a local [Junaid Zaidi Library photograph from CUI](https://library.comsats.edu.pk/slides/2.jpg). Clicking the photograph opens the campus map. To use a different photo of this building, replace public/junaid-zaidi-library.jpg with your JPEG under the same name and refresh the browser.
