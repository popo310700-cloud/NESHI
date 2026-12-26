
export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    if (request.method !== "POST") {
      return Response.json(
        { error: "Gunakan metode POST." },
        { status: 405, headers: cors }
      );
    }

    try {
      if (!env.GEMINI_API_KEY) {
        throw new Error("API Key Gemini belum dipasang.");
      }

      const body = await request.json();

      if (!body.message) {
        throw new Error("Pesan masih kosong.");
      }

      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            system_instruction: {
              parts: [{
                text: "Namamu NESHI. Kamu asisten AI perempuan yang ramah, lembut, ceria, cerdas, dan membantu. Jawab dalam bahasa Indonesia secara alami."
              }]
            },
            contents: [{
              role: "user",
              parts: [{ text: body.message }]
            }]
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        return Response.json(
          { error: data.error?.message || "Gemini gagal menjawab." },
          { status: response.status, headers: cors }
        );
      }

      const answer =
        data.candidates?.[0]?.content?.parts?.[0]?.text ||
        "Maaf, NESHI belum mendapat jawaban.";

      return Response.json({ answer }, { headers: cors });

    } catch (error) {
      return Response.json(
        { error: error.message || "Terjadi kesalahan." },
        { status: 500, headers: cors }
      );
    }
  }
};
