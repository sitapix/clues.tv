// tests should never use real services, even if there's an .env file in this project. this needs to be imported before anything from the server
for (const key of [
    "MONGO_CONNECTION_STRING",
    "OPENAI_SECRET_KEY",
    "USE_OPENAI_TTS",
    "FEEDBACK_EMAIL",
    "FEEDBACK_EMAIL_PASSWORD",
    "GA_MEASUREMENT_ID",
    "GA_API_SECRET"
]) {
    process.env[key] = "";
}
