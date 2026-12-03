
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  const json = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Content-Type": "application/json" }
    });

  if (!env.DB) {
    return json({ error: "La base de datos no está configurada." }, 500);
  }

  // CONSULTA PUBLICA DEL CATALOGO
  if (path === "/api" && method === "GET") {
    try {
      const result = await env.DB.prepare(
        `SELECT id, name, description, category, price,
                image_url, stock
         FROM products
         WHERE active = 1
         ORDER BY created_at DESC`
      ).all();

      return json(result.results || []);
    } catch (error) {
      return json({ error: "No fue posible consultar los productos." }, 500);
    }
  }

  // ACCESO ADMINISTRATIVO
  const adminRoutes = path.startsWith("/api/admin");

  if (!adminRoutes) {
    return json({ error: "Ruta no encontrada." }, 404);
  }

  if (!env.ADMIN_PASSWORD) {
    return json({ error: "Falta configurar ADMIN_PASSWORD en Cloudflare." }, 500);
  }

  if (path === "/api/admin/login" && method === "POST") {
    const password = request.headers.get("X-Admin-Password");

    if (password !== env.ADMIN_PASSWORD) {
      return json({ error: "Contraseña incorrecta." }, 401);
    }

    return json({ success: true });
  }

  // VERIFICAR CONTRASEÑA EN LAS DEMAS FUNCIONES ADMIN
  const password = request.headers.get("X-Admin-Password");

  if (password !== env.ADMIN_PASSWORD) {
    return json({ error: "Acceso no autorizado." }, 401);
  }

  try {
    // LISTAR TODOS LOS PRODUCTOS
    if (path === "/api/admin/products" && method === "GET") {
      const result = await env.DB.prepare(
        `SELECT id, name, description, category, price,
                image_url, stock, active
         FROM products
         ORDER BY created_at DESC`
      ).all();

      return json(result.results || []);
    }

    // REGISTRAR PRODUCTO
    if (path === "/api/admin/products" && method === "POST") {
      const data = await request.json();

      if (!data.name || !data.category) {
        return json({ error: "El nombre y la categoría son obligatorios." }, 400);
      }

      const result = await env.DB.prepare(
        `INSERT INTO products
         (name, description, category, price, image_url, stock, active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).bind(
        data.name,
        data.description || "",
        data.category,
        Number(data.price) || 0,
        data.image_url || "",
        Number(data.stock) || 0
      ).run();

      return json({ success: true, id: result.meta.last_row_id }, 201);
    }

    // IDENTIFICAR PRODUCTO PARA EDITAR O ELIMINAR
    const match = path.match(/^\/api\/admin\/products\/(\d+)$/);

    if (match) {
      const id = Number(match[1]);

      // ELIMINAR PRODUCTO
      if (method === "DELETE") {
        await env.DB.prepare(
          "DELETE FROM products WHERE id = ?"
        ).bind(id).run();

        return json({ success: true });
      }

      // ACTUALIZAR PRODUCTO
      if (method === "PUT") {
        const data = await request.json();

        const fields = [];
        const values = [];

        const allowed = [
          "name", "description", "category",
          "price", "image_url", "stock", "active"
        ];

        for (const field of allowed) {
          if (Object.prototype.hasOwnProperty.call(data, field)) {
            fields.push(field + " = ?");
            values.push(data[field]);
          }
        }

        if (!fields.length) {
          return json({ error: "No hay datos para actualizar." }, 400);
        }

        fields.push("updated_at = CURRENT_TIMESTAMP");
        values.push(id);

        await env.DB.prepare(
          `UPDATE products SET ${fields.join(", ")} WHERE id = ?`
        ).bind(...values).run();

        return json({ success: true });
      }
    }

    return json({ error: "Ruta no encontrada." }, 404);

  } catch (error) {
    return json({ error: "Error al procesar la solicitud." }, 500);
  }
}
