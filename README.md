# Wandr: AI travel planner with budget tracking
## Run
1. Install Node.js 18+, MySQL 8.0.16+ and Ollama.
2. `ollama pull llama3.2` and `ollama pull nomic-embed-text`
3. Copy `.env.example` to `.env`; set your MySQL password and a JWT secret.
4. `npm install`, `npm run setup`, `npm run ingest`, `npm start`
5. Open http://localhost:3000

## AI features (for your viva)
- **RAG**: files in `kb/` are split into chunks, embedded, stored in MySQL and ranked by cosine similarity; the best 3 are given to the LLM.
- **AI itinerary**: retrieval plus JSON output, saved to the database.
- **Smart expense**: natural language to a structured row.
- **Assistant**: answers from the notes and your own spending.

Add more `.md` files to `kb/` and run `npm run ingest` again.

## DBMS concepts
Primary, composite and foreign keys, cascade delete, CHECK, ENUM, triggers, aggregates, normalised tables (phones are separate).
The `transport` table is in the schema but has no screen yet.
