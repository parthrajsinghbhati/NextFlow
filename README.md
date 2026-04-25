# NextFlow

> A visual, node-based AI workflow builder — connect text, images, and video to language models and run multi-step pipelines without writing a single line of code.

![NextFlow Canvas](public/og.png)

---

## Overview

NextFlow is a full-stack web application that lets you visually assemble AI pipelines on an interactive canvas. Drag nodes onto the board, wire them together, and hit **Run** — the server executes the entire graph in the correct order and streams results back in real time.

---

## Features

### 🧩 Node Types

| Node | Description |
|---|---|
| **Text** | Type or paste any text to use as a prompt, system message, or input |
| **Upload Image** | Upload an image (any size); displayed at its native aspect ratio |
| **Upload Video** | Upload a video (any size, chunked upload); plays back inline |
| **LLM** | Run any Groq model or generate images with FLUX — see below |
| **Crop Image** | Crop a connected image by region (x, y, width, height in %) |
| **Extract Frame** | Pull a single frame from a video at a chosen `MM:SS` timestamp |

### 🤖 LLM Node — Model Options

**Text generation (via Groq)**
- Llama 3.1 8B — Fast
- Llama 3 8B
- Llama 3.3 70B — Best quality
- Llama 3 70B
- Gemma 2 9B

**Vision (image + text, via Groq)**
- Llama 4 Scout 17B
- Llama 4 Maverick 17B

**Image generation (free, no API key)**
- FLUX via Pollinations.ai — type a prompt, get a 512×512 to 1024×1024 image

### ⚡ Workflow Engine
- **Sequential DAG execution** — nodes run in topological order; upstream outputs are automatically passed downstream
- **Workflow-scoped runs** — each canvas is isolated; running one workflow never affects another
- **Ancestor pulsation** — when a node runs, the entire connected chain animates simultaneously
- **Run History** — per-workflow execution log in the right sidebar with node-level timing and status

### 📁 File Handling
- **Chunked video upload** — 4 MB per chunk, no file size limit, with real-time progress bar
- **Binary image upload** — streamed directly to disk, no base64 encoding
- **Static serving** — all media served from `public/uploads/` with zero latency

### 🎨 Canvas
- Thread-style edges (no arrowheads — clean wire look)
- Smart node placement — new nodes never spawn on top of existing ones
- Undo / Redo
- Export / Import workflow as JSON
- Minimap and fit-view controls

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router, TypeScript) |
| Canvas | React Flow (`@xyflow/react`) |
| State | Zustand |
| Auth | Clerk |
| Database | Prisma + Neon (PostgreSQL) |
| LLM / Vision | Groq API |
| Image Gen | Pollinations.ai (FLUX) |
| Image Processing | Sharp |
| Video Processing | FFmpeg (`fluent-ffmpeg`) |
| Styling | Tailwind CSS |

---

## Getting Started

### Prerequisites
- Node.js 18+
- FFmpeg installed on the system (`brew install ffmpeg`)
- A Groq API key — [get one free at console.groq.com](https://console.groq.com)
- A Clerk account for authentication
- A Neon PostgreSQL database

### 1. Clone and install

```bash
git clone https://github.com/parthrajsinghbhati/NextFlow.git
cd NextFlow
npm install
```

### 2. Configure environment variables

Create a `.env` file in the project root:

```env
# Database
DATABASE_URL="postgresql://..."

# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
CLERK_SECRET_KEY=sk_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard

# Groq API (for LLM and vision nodes)
GROQ_API_KEY=gsk_...
```

### 3. Set up the database

```bash
npx prisma generate
npx prisma db push
```

### 4. Create the uploads directory

```bash
mkdir -p public/uploads
```

### 5. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Example Workflows

### Ask an LLM
```
Text ("Explain black holes in simple terms")
  └─→ LLM (Llama 3.3 70B, Message handle) → Run
```

### Analyze an image
```
Upload Image
  └─→ LLM (Llama 4 Scout, Images handle)
Text ("What is in this image?")
  └─→ LLM (Message handle) → Run
```

### Generate an image from text
```
Text ("A futuristic city at sunset, cyberpunk style")
  └─→ LLM (model = FLUX, Prompt handle) → Generate Image
```

### Analyze a video frame
```
Upload Video
  └─→ Extract Frame (timestamp = 00:30)
        └─→ LLM (Llama 4 Scout, Images handle) → Run
Text ("Describe what's happening in this frame")
  └─→ LLM (Message handle)
```

### Crop then describe
```
Upload Image
  └─→ Crop Image (x=10%, y=10%, w=80%, h=80%)
        └─→ LLM (Llama 4 Scout, Images handle) → Run
Text ("What do you see?")
  └─→ LLM (Message handle)
```

---

## Project Structure

```
nextflow/
├── app/
│   ├── (dashboard)/        # Authenticated app pages
│   │   ├── dashboard/      # Workflow list
│   │   └── workflow/[id]/  # Canvas page
│   └── api/
│       ├── run/            # Workflow execution engine (DAG runner)
│       ├── upload/         # Chunked binary file upload
│       ├── history/        # Per-workflow run history
│       └── workflows/      # CRUD for workflow metadata
├── components/
│   ├── canvas/             # React Flow canvas and controls
│   ├── nodes/              # Individual node components
│   └── sidebar/            # Left (node palette) and Right (history) sidebars
├── store/
│   └── workflowStore.ts    # Zustand state — nodes, edges, execution, undo/redo
├── prisma/
│   └── schema.prisma       # Database schema
└── public/
    └── uploads/            # Uploaded media (git-ignored)
```

---

## Notes

- `AGENTS.md` and `CLAUDE.md` are AI coding assistant configuration files and have no effect on the running application.
- The `public/uploads/` directory is git-ignored. It must be created manually after cloning.
- Image generation via Pollinations.ai requires no API key and is completely free with no rate-limit registration.

---

## License

MIT
