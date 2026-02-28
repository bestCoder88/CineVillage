# CineVillage Admin Portal

CineVillage is a server-side rendered (SSR) management system designed for cinema staff to manage halls, movie schedules, and screenings. The system prioritizes **data integrity** and strictly follows the **MVC architecture**.

## Architecture
This project is built as a traditional **Server-Rendered Application**.
- **Pattern:** Model-View-Controller (MVC)
- **Flow:** Client → Request → Express Controller → MongoDB (Mongoose) → EJS/Pug Rendering → Client

## Tech Stack
- **Backend:** Express.js (Node.js)
- **Database:** MongoDB (via Mongoose)
- **Templating Engine:** [Insert EJS or Pug here]
- **Authentication:** Session-based with Passport.js/Bcrypt

## Additional Features (Function Requirements) 
1. 

## Data Integrity & Validation
- **Server-Side Validation:** All inputs are validated at the controller level before database persistence or view rendering.
- **Conflict Resolution:** Custom logic ensures hall availability by checking start and end-time boundaries for screenings.

## Getting Started
1. Clone the repo: `git clone [your-url]`
2. Install dependencies: `npm install`
3. Set up your `.env` file (PORT, MONGO_URI, SESSION_SECRET).
4. Start the server: `npm start`