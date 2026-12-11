// Retire the unused open proxy on existing installations after redeploy.
Deno.serve(() => Response.json({ error: "Paste the job description instead." }, { status: 410 }));
