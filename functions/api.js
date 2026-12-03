
export async function onRequest(context) {
  const { request, env } = context;

  // Verificar que la base de datos esté conectada
  if (!env.DB) {
    return Response.json(
      { error: "La base de datos no está configurada." },
      { status: 500 }
    );
  }

  const url = new URL(request.url);

  // Consultar productos activos
  if (request.method === "GET" && url.pathname === "/api") {
    try {
      const result = await env.DB.prepare(`
        SELECT id, name, description, category, price,
               image_url, stock
        FROM products
        WHERE active = 1
        ORDER BY created_at DESC
      `).all();

      return Response.json(result.results || [], {
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*"
        }
      });
    } catch (error) {
      return Response.json(
        { error: "No fue posible consultar los productos." },
        { status: 500 }
      );
    }
  }

  return Response.json(
    { error: "Ruta no encontrada." },
    { status: 404 }
  );
}
