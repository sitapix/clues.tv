// tests should never use real services, even if there's an .env file in this project. this needs to be imported before anything from the server
for (const key of ["TRIVIA_DB_PATH", "OPENAI_SECRET_KEY", "USE_OPENAI_TTS"]) {
    process.env[key] = "";
}
