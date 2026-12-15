# FindIt

indIt is a lost-and-found web app for university campuses and local communities. Users report items they lost or found, and the app suggests likely matches based on the description, category, location and date. Owners prove ownership by answering a question set by the finder, and the two users can message each other to arrange the return without sharing contact details.

CS 546 Final Project · GitHub: https://github.com/laurenflynn025/FindIt

## Group members

- Lauren Flynn
- Anshu Sharma
- Neil Motiani
- Yifan Lou

## Requirements

- [Node.js](https://nodejs.org/) (LTS version)
- [MongoDB Community Server](https://www.mongodb.com/try/download/community), running locally on the default port (`mongodb://localhost:27017`)

## Setup and running

1. Clone the repository and install the dependencies:

   ```bash
   git clone https://github.com/laurenflynn025/FindIt.git
   cd FindIt
   npm install
   ```

2. Make sure MongoDB is running, then seed the database with sample data:

   ```bash
   npm run seed
   ```

   **Note:** seeding deletes the `FindIt` database and recreates it with the sample data.

3. Start the server:

   ```bash
   npm start
   ```

4. Open http://localhost:3000 in your browser.

## Sample accounts

All sample accounts use the password **`Password123!`**

| Email | Role |
| --- | --- |
| alex.kim@example.com | user |
| priya.patel@example.com | user |
| marcus.lee@example.com | user |
| admin@example.com | admin |

You can also register a new account at `/register`.

## Features

- **Accounts and profiles:** register, sign in and sign out. The profile page lets users edit their details and lists their lost reports, found reports and claims. Users are either regular users or admins.
- **Lost and found reports:** create, view, edit, close and delete reports with a title, description, category, date and location. The location is chosen by clicking on a map.
- **Search and filtering:** search reports by keyword and filter by category, lost or found, date range and distance from your current location. Results can be shown as a list (`/search`) or on a map (`/reports/map`).
- **Automatic matching:** when a report is created, it is compared against open reports of the opposite type using a weighted score (category, description keywords, distance and date). Users see a ranked list of likely matches.
- **Claims and ownership verification:** to claim a found item, the user answers the finder's verification question. The finder approves or denies each claim, and only one claim per item can be approved. An item is marked Returned only after the finder marks it as handed over and the owner confirms.
- **Messaging:** users can message each other about a pair of reports without sharing contact information.
- **Notifications:** users are notified about new matches, claim updates and new messages, with unread counts in the nav bar.
- **Admin dashboard:** admins see activity statistics (built with MongoDB aggregation) and can remove inappropriate reports.
- **Flagging:** users can flag suspicious reports or claims, and admins review the flags on the admin dashboard.

## Item statuses

| Status | Meaning |
| --- | --- |
| Lost | The owner reported the item and is still looking for it |
| Found | The item was found and has no active claim |
| Claim Pending | At least one claim is waiting for the finder to review it |
| Approved | The finder approved a claim and the users are arranging the return |
| Returned | The finder handed the item over and the owner confirmed it |
| Closed | The creator closed the report before it was returned |

## Technologies

- **Node.js** and **Express** for the server
- **Express Handlebars** for the HTML templates
- **MongoDB** with the official `mongodb` driver
- **express-session** for sign-in sessions
- **bcrypt** for password hashing
- **xss** to clean user input
- **Leaflet** (loaded from unpkg) for the interactive maps
- Plain client-side JavaScript for form validation, AJAX requests and the maps (no front-end frameworks)

## Security

- Passwords are hashed with bcrypt and never stored or shown in plain text.
- All input is validated in three places: in the browser, in the routes and in the data functions.
- Text input is cleaned with the `xss` package, and Handlebars escapes all user content on the page.
- Pages that need an account check for a signed-in session, and admin pages check the user's role.

## Project structure

```
FindIt/
├── app.js             Express server setup
├── middleware.js      Sign-in checks, request logging, nav bar data
├── helpers.js         Shared validation functions
├── config/            MongoDB connection and collections
├── data/              Database functions for each collection
├── routes/            Express routes
├── views/             Handlebars pages and layout
├── public/            CSS and client-side JavaScript
└── tasks/seed.js      Sample data (npm run seed)
```