# 🤖 Zara — Multilingual AI Shopping Assistant for Kapruka

Zara is a premium, high-performance conversational shopping assistant for [Kapruka.com](https://www.kapruka.com) (Sri Lanka's leading e-commerce platform). She talks like a helpful friend, offering seamless product browsing, delivery calculation, order placement, and shipment tracking natively in **English**, **Sinhala (සිංහල)**, or **Singlish** (Sinhala romanized in English script).

The system is built on a modern, decentralized stack utilizing the **Model Context Protocol (MCP)**, **NVIDIA's DeepSeek v4 Pro** model, and **Next.js**.

---

## ✨ Key Features

- **🌐 Native Multilingual Support**: Automatically detects input languages (English, Sinhala script, or romanized Singlish) and adapts the conversation style, tone, and vocabulary accordingly.
- **🔌 Model Context Protocol (MCP)**: Directly connected to Kapruka's official MCP server to perform live searches, category lookups, delivery city coverage checking, guest checkout link generation, and real-time order tracking.
- **⚡ Performance Optimized**: Uses single-session MCP connection batching and programmatically capped LLM loops to deliver responses in under **35s–50s** (saving ~60% latency compared to multi-turn agents).
- **🎨 Dark-Glass Premium UI**: A highly polished, responsive interface built with glassmorphism, native dark-mode styling (fully compatible with Dark Reader), and micro-animations.
- **🎙️ Voice Search**: Integrated Speech Recognition allowing users to talk directly to the agent in their native tongue.
- **🛒 Native Checkout Flow**: Complete cart system with an animated multi-step Checkout panel (Delivery inputs, Order Review, and instant payment links).

---

## 🏗️ Architecture

```mermaid
graph TD
    User([User]) <--> NextJS[Next.js App Router Frontend]
    NextJS <--> Flask[Flask Python Backend]
    Flask <--> DeepSeek[NVIDIA DeepSeek v4 Pro LLM]
    Flask <--> MCP[Kapruka MCP Server]
    MCP <--> Kapruka[Kapruka Database & APIs]
```

- **Frontend**: Next.js 16, Tailwind CSS, Framer Motion, Web Speech API.
- **Backend**: Flask (threaded WSGI Server), `mcp` SDK, Python-dotenv.
- **LLM Engine**: DeepSeek-v4-pro via NVIDIA API (with tool call execution).
- **Tool Protocol**: Model Context Protocol (HTTP Streamable client).

---

## 🚀 Getting Started

### 1. Prerequisites
- Python 3.10+
- Node.js 22 LTS

### 2. Backend Setup
1. Navigate to the `backend` directory:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   # On Windows (Command Prompt):
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Create a `.env` file inside the `backend` directory and add your NVIDIA key:
   ```env
   NVIDIA_API_KEY=your_nvidia_api_key_here
   ```
5. Start the backend server:
   ```bash
   python app.py
   ```
   *The server runs by default on `http://127.0.0.1:5000`.*

### 3. Frontend Setup
1. Navigate to the `frontend` directory:
   ```bash
   cd ../frontend
   ```
2. Install npm packages:
   ```bash
   npm install
   ```
3. Create a `.env.local` file inside the `frontend` directory:
   ```env
   NEXT_PUBLIC_BACKEND_URL=http://localhost:5000
   ```
4. Start the Next.js development server:
   ```bash
   npm run dev
   ```
   *Open `http://localhost:3000` in your browser.*

---

## Hosting Zara

Use the existing Next.js App Router in `frontend/app/` and the TypeScript configuration in `frontend/next.config.ts`.

### Render web service

- Root directory — `backend`
- Build command — `pip install -r requirements.txt`
- Start command — `gunicorn --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 120 app:app`
- Health check path — `/api/health`
- Set `NVIDIA_API_KEY` in the service environment. Keep the key out of Git and the frontend. See [backend/.env.example](backend/.env.example).

### Vercel project

- Root directory — `frontend`
- Framework — Next.js
- Set `NEXT_PUBLIC_BACKEND_URL` to the Render service's HTTPS origin without a trailing slash or `/api`. See [frontend/.env.example](frontend/.env.example).
- Build with `npm run build`. Redeploy if the public backend URL changes.

Check the backend health endpoint, then test a product search from the frontend. Before enabling public traffic, restrict CORS to your frontend origins and apply API usage limits.

---

## 🛠️ Tool Definition Schemas

Zara utilizes the following MCP tools dynamically parsed from the protocol server:
- `kapruka_list_categories`: Lists product catalogs.
- `kapruka_search_products`: Searches by query, filters by price/stock, and returns bestseller indices.
- `kapruka_check_delivery`: Calculates shipping fees and date restrictions for specific cities.
- `kapruka_create_order`: Builds guest order checkouts.
- `kapruka_track_order`: Checks live package delivery status.

---

## 📄 License
This project is licensed under the MIT License - see the LICENSE file for details.
