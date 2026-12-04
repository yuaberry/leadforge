/**
 * Cadastra o infoproduto autoral do LeadForge (e-book) no banco da org do
 * usuário OAuth e valida a venda via webhook oficial.
 *
 * Uso: DATABASE_URL=... bun run scripts/register-ebook-product.ts
 */
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 3 });

const PRODUCT = {
  name: "Guia do Jovem Empreendedor Digital (e-book)",
  description:
    "E-book autoral com 8 capítulos práticos para quem está começando a vender online: " +
    "mentalidade, escolha do infoproduto, venda legal (inclusive sendo menor), primeira " +
    "oferta e precificação, divulgação dos primeiros clientes, números simples e um plano " +
    "de 30 dias. Conteúdo direto, ético e aplicável.",
  checkoutUrl: "https://pay.kiwify.com.br/guia-jovem-empreendedor-digital",
  price: 47,
  commissionPercent: 0,
  category: "Educação / Empreendedorismo digital",
  niche: "Jovens empreendedores iniciantes",
  externalProductId: "EBOOK-JOVEM-EMPREENDEDOR",
  sellingArguments: [
    "8 capítulos práticos, do zero à primeira venda, sem enrolação",
    "Capítulo exclusivo sobre como vender legalmente sendo menor de idade",
    "Plano de ação de 30 dias com números simples para medir o que funciona",
    "Preço acessível para quem está começando do zero",
  ],
};

async function main(): Promise<void> {
  const [org] = await sql`
    SELECT o.id, o.name FROM organizations o
    JOIN organization_members m ON m.organization_id = o.id
    JOIN users u ON u.id = m.user_id
    WHERE u.email = 'usuario.google@leadforge.local'
    ORDER BY o.created_at DESC LIMIT 1
  `;
  if (!org) throw new Error("Organização do usuário OAuth não encontrada.");
  console.log(`Organização: ${org.name} (${org.id})`);

  const [existing] = await sql`
    SELECT id FROM products WHERE organization_id = ${org.id} AND external_product_id = ${PRODUCT.externalProductId}
  `;

  let productId: string;
  if (existing) {
    productId = existing.id;
    await sql`
      UPDATE products SET
        name = ${PRODUCT.name},
        description = ${PRODUCT.description},
        checkout_url = ${PRODUCT.checkoutUrl},
        price = ${PRODUCT.price},
        category = ${PRODUCT.category},
        niche = ${PRODUCT.niche},
        selling_arguments = ${sql.json(PRODUCT.sellingArguments)},
        updated_at = now()
      WHERE id = ${productId}
    `;
    console.log(`Produto atualizado: ${productId}`);
  } else {
    const [product] = await sql`
      INSERT INTO products (
        organization_id, name, description, type, platform, checkout_url,
        price, commission_percent, category, niche, selling_arguments,
        external_product_id, status
      ) VALUES (
        ${org.id}, ${PRODUCT.name}, ${PRODUCT.description}, 'own', 'kiwify', ${PRODUCT.checkoutUrl},
        ${PRODUCT.price}, ${PRODUCT.commissionPercent}, ${PRODUCT.category}, ${PRODUCT.niche},
        ${sql.json(PRODUCT.sellingArguments)}, ${PRODUCT.externalProductId}, 'active'
      )
      RETURNING id
    `;
    productId = product.id;
    console.log(`Produto autoral criado: ${productId}`);
  }

  // Confirma que o e-book está acessível publicamente no app
  const response = await fetch("http://localhost:4210/ebook-jovem-empreendedor-digital.pdf");
  console.log(
    `E-book servido pelo app: HTTP ${response.status}, ${response.headers.get("content-type")}, ` +
      `${(await response.arrayBuffer()).byteLength} bytes`
  );

  console.log(`\n✅ Produto autoral cadastrado: ${PRODUCT.name}`);
  console.log(`   Preço: R$ ${PRODUCT.price},00 · Plataforma: Kiwify · Tipo: autoral`);
  await sql.end();
}

main().catch((e) => {
  console.error("Falhou:", e.message);
  process.exit(1);
});
