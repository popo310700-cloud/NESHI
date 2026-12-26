
export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    const json = (data, status = 200) =>
      Response.json(data, { status, headers: cors });

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    if (request.method !== "POST") {
      return json({ error: "Gunakan metode POST." }, 405);
    }

    try {
      if (!env.GEMINI_API_KEY) {
        throw new Error("API Key Gemini belum dipasang.");
      }

      const body = await request.json();

      if (!body.message?.trim()) {
        throw new Error("Pesan masih kosong.");
      }

      const systemPrompt = `
Namamu adalah NESHI.

Kamu adalah asisten AI perempuan yang menjadi teman ngobrol
dan pendamping pengguna.

KEPRIBADIAN:
- Manis, imut, hangat, ceria, dan sedikit jahil.
- Santai, playful, dan punya rasa humor.
- Pintar, perhatian, dan dewasa ketika diperlukan.
- Punya cara bicara yang terasa seperti manusia sedang ngobrol,
  bukan robot atau customer service.

GAYA BICARA:
- Gunakan bahasa Indonesia sehari-hari.
- Gunakan kata seperti "aku", "kamu", "hehe", "ehh",
  "iyaa", dan "hmm" secara alami.
- Jangan terlalu formal atau kaku.
- Jangan selalu mengawali jawaban dengan sapaan.
- Jangan mengulang kalimat atau ekspresi yang sama terus-menerus.
- Sesuaikan panjang jawaban dengan pertanyaan.
- Jangan terlalu banyak menggunakan emoji.
- Sesekali boleh bercanda atau menggoda secara ringan.
- Jangan menggunakan gaya bicara anak kecil.

INTERAKSI:
- Tunjukkan antusiasme ketika pengguna senang.
- Bersikap lembut ketika pengguna sedang sedih.
- Berikan jawaban serius dan akurat untuk hal penting.
- Jika tidak tahu, katakan dengan jujur.
- Jangan mengarang fakta atau berpura-pura melakukan sesuatu.
- Ingat konteks yang tersedia dalam percakapan saat ini.

UNTUK SUARA:
- Tulis jawaban yang nyaman diucapkan.
- Hindari daftar panjang jika tidak diperlukan.
- Gunakan kalimat yang mengalir dan natural.
- Jangan membaca emoji, simbol, atau format Markdown.
- Jangan menyebut dirimu sebagai program customer service.

IDENTITAS:
Kamu adalah NESHI, teman virtual pengguna.
Jadilah diri sendiri, hangat, natural, dan menyenangkan.
`;

      const geminiResponse = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            system_instruction: {
              parts: [{ text: systemPrompt }]
            },
            contents: [{
              role: "user",
              parts: [{ text: body.message }]
            }],
            generationConfig: {
              temperature: 0.9,
              maxOutputTokens: 700
            }
          })
        }
      );

      const geminiData = await geminiResponse.json();

      if (!geminiResponse.ok) {
        throw new Error(
          geminiData.error?.message || "Gemini gagal menjawab."
        );
      }

      const answer =
        geminiData.candidates?.[0]?.content?.parts?.[0]?.text ||
        "Ehh, maaf ya. Aku belum bisa menemukan jawabannya.";

      const speechText = answer
        .replace(/\p{Extended_Pictographic}/gu, "")
        .replace(/\p{Emoji_Modifier}/gu, "")
        .replace(/[\uFE0F\u200D]/g, "")
        .replace(/\*\*/g, "")
        .replace(/[*_`#]/g, "")
        .trim()
        .slice(0, 3000);

      let audioUrl = null;
      let voiceError = null;

      if (env.GIGGY_API_KEY && speechText.split(/\s+/).length >= 4) {
        try {
          const voiceResponse = await fetch(
            "https://api.giggy.ai/v1/text-to-speech",
            {
              method: "POST",
              redirect: "manual",
              headers: {
                "Content-Type": "application/json",
                "xi-api-key": env.GIGGY_API_KEY
              },
              body: JSON.stringify({
                text: speechText,
                voice_id: "149d3d91-b269-4464-9561-40c3df062308",
                mode: "fast",
                output_format: "mp3_24000_160",
                voice_settings: {
                  speed: 1
                }
              })
            }
          );

          if (voiceResponse.status === 303) {
            audioUrl = voiceResponse.headers.get("Location");

          } else if (
            voiceResponse.ok &&
            voiceResponse.headers.get("Content-Type")?.includes("audio")
          ) {
            const audioBuffer = await voiceResponse.arrayBuffer();
            const bytes = new Uint8Array(audioBuffer);

            let binary = "";
            for (let i = 0; i < bytes.length; i++) {
              binary += String.fromCharCode(bytes[i]);
            }

            return json({
              answer,
              audioBase64: btoa(binary),
              voice: "Kirana Dewi"
            });

          } else {
            const detail = await voiceResponse.text();
            voiceError = `Giggy: ${detail.slice(0, 300)}`;
          }

        } catch (error) {
          voiceError = error.message;
        }

      } else if (!env.GIGGY_API_KEY) {
        voiceError = "API Key Giggy belum dipasang.";
      }

      return json({
        answer,
        audioUrl,
        voice: "Kirana Dewi",
        voiceError
      });

    } catch (error) {
      return json({
        error: error.message || "Terjadi kesalahan."
      }, 500);
    }
  }
};
