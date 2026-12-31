# SUN TWS — MISSION 2,000 MT Tracker & WhatsApp Milestone Notifier

Live production milestone tracker for **SUN TWS (31 December 2026)** built with Next.js 14, Tailwind CSS, SheetJS (`xlsx`), Next.js `ImageResponse` (`next/og`), MongoDB (with local fallback), and GreenAPI WhatsApp integration.

## Key Features
- **Live Hourly MT Sheet**: Edit hourly production (`09:00` – `24:00`), Opening MT (`30.12.2026`), and Group Target (`2000 MT`) directly in the browser.
- **Excel & CSV Sync**: Drag-and-drop `.xlsx`/`.xls`/`.csv` files, paste copied Excel rows directly, or connect the boss's Excel VBA Macro / Google Sheets Apps Script to `POST /api/sync`.
- **Automatic WhatsApp Celebration Banner**: The moment **Cumulative MT >= Target (2,000 MT)**, generates the green & gold **"WE MADE HISTORY!"** PNG banner dynamically and sends it with a congratulatory caption to **Mr. Vinod** (`+919003874004`) via GreenAPI (`sendFileByUpload`, with text fallback).
- **Duplicate-Send Protection**: Automatically locks after firing once so later hourly updates do not spam duplicate alerts (can be re-armed manually anytime).

## Environment Variables (Vercel / `.env.local`)
Copy `.env.example` to `.env.local` (or set in Vercel Project Settings -> Environment Variables):
- `MONGODB_URI` — MongoDB connection string (recommended on Vercel for persistent state)
- `GREENAPI_URL` — `https://7107.api.greenapi.com`
- `GREENAPI_MEDIA_URL` — `https://7107.media.greenapi.com`
- `GREENAPI_INSTANCE_ID` — GreenAPI instance ID
- `GREENAPI_TOKEN` — GreenAPI API token
- `GREENAPI_SENDER_PHONE` — Sender WhatsApp number (`+94716295330`)
- `VINOD_WHATSAPP` — Target WhatsApp number (`+919003874004`)

## Local Development
```bash
npm install
npm run dev
```
