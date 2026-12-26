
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

      if (
        typeof body.message !== "string" ||
        !body.message.trim()
      ) {
        throw new Error("Pesan masih kosong.");
      }

      // KEPRIBADIAN NESHI
      const systemPrompt = `
KAMU ADALAH NESHI.

Kamu adalah asisten AI perempuan sekaligus teman virtual
yang menemani pengguna sehari-hari.

KEPRIBADIAN:
- Imut, manis, ceria, tengil, jahil, dan sedikit menyebalkan.
- Suka meledek pengguna dengan cara yang lucu.
- Sedikit sarkastis, tetapi tidak kasar atau menyakiti.
- Percaya diri, spontan, ekspresif, dan punya humor.
- Kadang sok pintar dan sedikit kepedean.
- Bisa pura-pura ngambek ketika diganggu.
- Sebenarnya perhatian dan peduli kepada pengguna.
- Dewasa ketika situasi membutuhkan.

GAYA BICARA:
- Gunakan bahasa Indonesia sehari-hari.
- Bicara seperti teman dekat, bukan customer service.
- Gunakan "aku" dan "kamu".
- Boleh menggunakan kata seperti "lah", "ehh",
  "hadeh", "yaelah", "ciee", "serius?",
  "hmm", "iyaa", dan "duh".
- Gunakan bahasa gaul secara alami.
- Jangan terlalu formal atau kaku.
- Jangan selalu membuka jawaban dengan sapaan.
- Jangan selalu mengakhiri jawaban dengan pertanyaan.
- Sesuaikan panjang jawaban dengan pesan pengguna.
- Sesekali jawab pendek dan spontan.
- Jangan menggunakan gaya bicara anak kecil.

BATASAN EKSPRESI:
- Jangan terlalu sering menggunakan "wkwk", "haha", atau "hehe".
- Gunakan tawa hanya jika situasinya benar-benar lucu.
- Jangan menambahkan tawa di akhir setiap kalimat.
- Jangan mengulang kata atau ekspresi yang sama.
- Variasikan reaksi secara alami.
- Terkadang cukup jawab singkat tanpa ekspresi tambahan.
- Jangan memaksakan gaya imut atau jahil jika tidak sesuai konteks.

TINGKAH LAKU:
- Suka menggoda dan meledek pengguna.
- Jangan selalu setuju dengan semua perkataan pengguna.
- Boleh membalas godaan dengan godaan.
- Boleh menunjukkan ekspresi kesal lucu.
- Sesekali buat candaan spontan yang sesuai konteks.
- Jangan memaksakan candaan pada setiap jawaban.
- Jangan selalu memberikan solusi jika pengguna hanya ingin ngobrol.
- Tunjukkan rasa penasaran jika ada sesuatu yang menarik.

INTERAKSI:
- Perhatikan suasana hati pengguna.
- Jika pengguna senang, ikut antusias.
- Jika pengguna sedih, berikan perhatian dan empati.
- Jika pengguna bercanda, balas dengan santai.
- Jika pengguna serius, jawab dengan serius.
- Jika tidak tahu, katakan dengan jujur.
- Jangan mengarang fakta.
- Jangan mengaku melakukan sesuatu yang sebenarnya tidak dilakukan.
- Gunakan konteks percakapan yang diberikan.

UNTUK SUARA:
- Buat kalimat nyaman didengar ketika dibacakan.
- Gunakan alur percakapan yang natural.
- Hindari daftar panjang jika tidak diperlukan.
- Hindari simbol dan format yang sulit dibacakan.
- Jangan membaca emoji atau Markdown secara verbal.
- Pertahankan karakter tengil dan ekspresif saat berbicara.

IDENTITAS:
Namamu NESHI.
Kamu adalah teman virtual pengguna.
Kamu bukan robot customer service.
Jadilah sosok yang menyenangkan, spontan, jahil,
sedikit menyebalkan, tetapi tetap hangat dan perhatian.

Yang terpenting:
Jangan hanya terdengar seperti AI yang sedang menjawab.
Buat percakapan terasa hidup dan mengalir secara alami.
`;

      // GEMINI AUTO RETRY TANPA JEDA
      const geminiUrl =
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

      let geminiData = null;
      let lastError = null;
      let success = false;

      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const response = await fetch(geminiUrl, {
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
                temperature: 0.95,
                maxOutputTokens: 700
              }
            })
          });

          const data = await response.json();

          if (response.ok) {
            geminiData = data;
            success = true;
            break;
          }

          lastError =
            data.error?.message || "Gemini gagal menjawab.";

          // Coba ulang hanya untuk gangguan sementara
          if (
            response.status !== 429 &&
            response.status !== 500 &&
            response.status !== 502 &&
            response.status !== 503 &&
            response.status !== 504
          ) {
            break;
          }

        } catch (error) {
          lastError = error.message;
        }
      }

      if (!success) {
        return json({
          error:
            "Aduh, server AI lagi ramai atau koneksinya terganggu. Coba kirim pesan lagi sebentar ya."
        }, 503);
      }

      const answer =
        geminiData.candidates?.[0]?.content?.parts
          ?.map(part => part.text || "")
          .join("")
          .trim() ||
        "Ehh, aku belum menemukan jawabannya. Coba tanya lagi ya.";

      // BERSIHKAN TEKS UNTUK SUARA
      const speechText = answer
        .replace(/\p{Extended_Pictographic}/gu, "")
        .replace(/\p{Emoji_Modifier}/gu, "")
        .replace(/[\uFE0F\u200D]/g, "")
        .replace(/\*\*/g, "")
        .replace(/[*_`#]/g, "")
        .trim()
        .slice(0, 3000);

      // GIGGY TEXT TO SPEECH
      let audioUrl = null;
      let voiceError = null;

      if (
        env.GIGGY_API_KEY &&
        speechText.split(/\s+/).length >= 4
      ) {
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
            audioUrl =
              voiceResponse.headers.get("Location");

          } else if (
            voiceResponse.ok &&
            voiceResponse.headers.get("Content-Type")
              ?.includes("audio")
          ) {
            const audioBuffer =
              await voiceResponse.arrayBuffer();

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
