# Aegis ChatDesk Proxy (Groq)

This server keeps your Groq API key **on the server** (safe) and lets the desktop app work for everyone.

## Local run
1) Install Node.js (LTS)
2) In this `server/` folder:
   - `npm install`
   - Copy `.env.example` to `.env` and set `GROQ_API_KEY`
   - `npm start`
3) Test in browser:
   - `http://localhost:3000/` (health)
   - POST `http://localhost:3000/v1/chat`

## Deploy (Render/Railway)
- Put `GROQ_API_KEY` in the platform Environment Variables (never in code)
- Start command: `npm start`
- After deploy you’ll get a public URL like `https://your-service.onrender.com`
