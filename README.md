# 🧵 Toga Tex BD — Modular CMS Corporate Website

Toga Tex BD is a modular, content-managed corporate website built for a premier apparel sourcing agency and garments buying house based in Bangladesh. It connects global clothing brands with compliant apparel manufacturers.

The project features a **fully dynamic client-side rendering architecture** backed by a **Node.js/Express server** and a local **JSON-based database**, allowing administrative users to manage site contents, translations, visual themes, styling variables, and customer form submissions in real-time.

---

## 🌟 Key Features

### 1. Modern Aesthetic Themes
The site is built with rich CSS custom properties and supports three distinct design palettes out of the box, toggleable from the admin dashboard:
*   **Corporate Elegance**: Playfair Display & Inter fonts. Sophisticated slate-blue background, gold/bronze highlights, and premium traditional layouts.
*   **Minimalist**: Space Grotesk typography. High-contrast monochrome palette, sharp corners (`0px` border-radius), and generous whitespace.
*   **Creative Tech**: Outfit & Sora typography. Futuristic dark mode with electric neon cyan gradients and a dynamic interactive particle background canvas.

### 2. Live Content Management System (CMS)
Admins can modify almost every aspect of the site without editing code:
*   **Hero Section**: Edit headlines, sub-headlines, call-to-action button text, links, and background styles (gradients, solid colors, uploaded images, or particle canvases).
*   **About Us & Stats**: Update the corporate story, upload a main about photo, and manage numeric statistics cards.
*   **Services Editor**: Add, edit, or delete service cards, complete with custom descriptions and illustrative icons.
*   **Product Portfolio Gallery**: Categorize garments (e.g., Knitwear, Denim, Woven, Sweater), add new items with specifications, upload photos, and update links.
*   **Leadership Team**: Add and modify leadership profiles with role titles, emails, LinkedIn links, and photos.
*   **Contact Details**: Dynamically update office addresses, phone numbers, and emails.

### 3. Native Multilingual Support (English & Bengali)
*   Full support for **English (EN)** and **Bengali (BN)** translations.
*   The system loads translation sets dynamically based on the language selected on the header dropdown.
*   Both languages are fully customizable and editable within the Admin panel.

### 4. Interactive UX/UI Elements
*   **Scroll-Triggered Reveal Animations**: Smooth fade-up effects when scrolling through the sections (can be disabled globally in theme settings).
*   **Interactive Particle Canvas**: Lightweight, physics-based canvas particles that drift and react to mouse movement in the tech theme.
*   **Responsive Header & Navigation**: Smooth navigation links, sticky header on scroll, and a modular hamburger menu on mobile viewports.
*   **Toast Notifications**: Animated pop-up cues to confirm actions like form submission or CMS database updates.

### 5. Admin Dashboard & Analytics
*   **Secure Session Authentication**: Mock authentication screen (default login: `admin` / `admin123`).
*   **Visual Charts**: Integrates **Chart.js** to display mock monthly visitor traffic trends and category interest distributions.
*   **Form Submissions Manager**: View real-time contact inquiries submitted by clients, including submission timestamp, email, subject, message body, and a delete action.
*   **Media Upload System**: Integrates `multer` to drag-and-drop or click-to-upload files directly to the server's filesystem, generating public-accessible image URLs instantly.

---

## 📁 Project Structure

```text
TTBD/
├── data/
│   ├── content.json          # Core CMS Database (themes, translations, menu, portfolio, team, stats)
│   └── submissions.json      # Log of contact form inquiries
├── public/
│   ├── css/
│   │   └── style.css         # Core CSS layout, visual variables, animations, and theme styles
│   ├── js/
│   │   ├── admin.js          # CMS administration dashboard app logic and CRUD modals
│   │   └── app.js            # Main client-side script for public site render, translations, and canvas
│   ├── uploads/              # Destination folder for uploaded images
│   ├── admin.html            # Admin dashboard interface layout
│   └── index.html            # Public website homepage layout
├── node_modules/             # Dependency tree
├── package.json              # App metadata and dependencies
├── server.js                 # Express server API endpoints and Multer storage config
└── README.md                 # Project documentation
```

---

## 🚀 Getting Started

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) (v16 or higher recommended) installed on your machine.

### Installation
1. Clone the project or open the project folder in your terminal.
2. Install the required dependencies:
   ```bash
   npm install
   ```

### Running the Application
Start the development server:
```bash
npm run dev
```
Alternatively, you can run:
```bash
npm start
```

Once started, the application will be hosted locally at:
*   **Public Website**: [http://localhost:3000](http://localhost:3000)
*   **Admin Dashboard**: [http://localhost:3000/admin.html](http://localhost:3000/admin.html)

### Administrative Credentials
Access to the Admin Panel (`/admin.html`) is restricted to authorized personnel:
*   **Username**: `admin`
*   **Password**: Configured in secure environment credentials (`data/credentials.json`)

---

## 🔌 API Endpoints

The Express server in `server.js` exposes the following RESTful routes:

### CMS Content
*   `GET /api/content`: Reads and returns the entire `data/content.json` structure containing site data.
*   `POST /api/content`: Replaces the contents of `data/content.json` with the payload sent in the request body.

### Contact Submissions
*   `GET /api/submissions`: Returns an array of customer contact submissions sorted newest first.
*   `POST /api/submissions`: Appends a new submission containing name, email, subject, message, and a generated timestamp.
*   `DELETE /api/submissions/:id`: Removes a contact form submission with the corresponding ID.

### Authentication & Media
*   `POST /api/admin/login`: Verifies the credentials and sends back a session token.
*   `POST /api/upload`: Receives a single image file via the `file` field name, saves it to `public/uploads/` with a unique filename, and returns the relative file URL. (File limit: 10MB).

---

## 🎨 Theme & Layout Customization

The design layout relies heavily on CSS variables injected into the `:root` element. When a theme is selected, the CMS content changes, and Javascript overrides variables like:

*   `--primary-rgb`: Red, green, blue color coordinates for background headers and hero elements.
*   `--secondary-rgb`: Color coordinates for sections and sidebar elements.
*   `--accent-rgb`: Highlights, buttons, badges, links.
*   `--font-heading` & `--font-body`: Custom font-families loaded from Google Fonts (e.g., *Playfair Display*, *Inter*, *Outfit*, *Sora*, *Space Grotesk*).
*   `--border-radius`: Global curve values (e.g., `4px`, `0px`, `12px`).

These changes are applied dynamically on the client without requiring server compilation or stylesheet updates.

---

## 🛡️ License & Copyright

**All rights reserved. Copyright © 2026 Toga Tex BD ([togatexbd.com](https://togatexbd.com)).**

This software, source code, design, digital assets, and documentation are strictly **proprietary and confidential**. 

This is **NOT** an open-source project. No part of this repository or its assets may be copied, cloned, reproduced, modified, distributed, published, sublicensed, or used in any manner without prior explicit written permission from Toga Tex BD.
