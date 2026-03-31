import "dotenv/config";

import { faker } from "@faker-js/faker";
import { Pool, neonConfig } from "@neondatabase/serverless";
import pg from "pg";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

const url = process.env.DEMO_DATABASE_URL!;
console.log(url)
const isNeon = url.includes("neon.tech");

const pool = isNeon
  ? new Pool({ connectionString: url, connectionTimeoutMillis: 30000, idleTimeoutMillis: 60000 })
  : (() => {
      const parsed = new URL(url);
      parsed.searchParams.delete("sslmode");
      parsed.searchParams.delete("channel_binding");
      return new pg.Pool({
        connectionString: parsed.toString(),
        connectionTimeoutMillis: 30000,
        idleTimeoutMillis: 60000,
        ssl: url.includes("sslmode=require") || url.includes("supabase.co") || url.includes("aivencloud.com")
          ? { rejectUnauthorized: false }
          : undefined,
      });
    })();

async function seed() {
  const client = await pool.connect();

  try {
    console.log("🌱 Starting seed...");
    await client.query("BEGIN");

    // ── Drop & recreate ──────────────────────────────────────────────────
    await client.query(`
      DROP TABLE IF EXISTS reviews, order_items, orders, products, categories, customers CASCADE;

      CREATE TABLE customers (
        id         SERIAL PRIMARY KEY,
        name       TEXT NOT NULL,
        email      TEXT UNIQUE NOT NULL,
        city       TEXT NOT NULL,
        state      TEXT NOT NULL,
        country    TEXT NOT NULL DEFAULT 'US',
        segment    TEXT NOT NULL CHECK (segment IN ('B2C','B2B','VIP')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE categories (
        id   SERIAL PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        slug TEXT UNIQUE NOT NULL
      );

      CREATE TABLE products (
        id          SERIAL PRIMARY KEY,
        name        TEXT NOT NULL,
        category_id INT NOT NULL REFERENCES categories(id),
        price       NUMERIC(10,2) NOT NULL,
        cost        NUMERIC(10,2) NOT NULL,
        sku         TEXT UNIQUE NOT NULL,
        stock       INT NOT NULL DEFAULT 0,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE orders (
        id          SERIAL PRIMARY KEY,
        customer_id INT NOT NULL REFERENCES customers(id),
        status      TEXT NOT NULL CHECK (status IN ('pending','processing','shipped','delivered','cancelled')),
        total       NUMERIC(12,2) NOT NULL,
        created_at  TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE order_items (
        id         SERIAL PRIMARY KEY,
        order_id   INT NOT NULL REFERENCES orders(id),
        product_id INT NOT NULL REFERENCES products(id),
        quantity   INT NOT NULL,
        unit_price NUMERIC(10,2) NOT NULL
      );

      CREATE TABLE reviews (
        id          SERIAL PRIMARY KEY,
        customer_id INT NOT NULL REFERENCES customers(id),
        product_id  INT NOT NULL REFERENCES products(id),
        order_id    INT NOT NULL REFERENCES orders(id),
        rating      INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
        body        TEXT,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log("  ✓ Tables created");

    // ── Categories ───────────────────────────────────────────────────────
    const categoryNames = [
      "Electronics",
      "Clothing",
      "Home & Kitchen",
      "Books",
      "Sports",
      "Beauty",
      "Toys",
      "Automotive",
    ];
    const categoryIds: number[] = [];
    for (const name of categoryNames) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "-");
      const res = await client.query(
        `INSERT INTO categories (name, slug) VALUES ($1, $2) RETURNING id`,
        [name, slug],
      );
      categoryIds.push(res.rows[0].id);
    }
    console.log(`  ✓ ${categoryNames.length} categories`);

    // ── Products (80) ────────────────────────────────────────────────────
    const productIds: number[] = [];
    for (let i = 0; i < 80; i++) {
      const catId = faker.helpers.arrayElement(categoryIds);
      const price = parseFloat(faker.commerce.price({ min: 5, max: 500 }));
      const cost = parseFloat(
        (price * faker.number.float({ min: 0.3, max: 0.7 })).toFixed(2),
      );
      const res = await client.query(
        `INSERT INTO products (name, category_id, price, cost, sku, stock)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [
          faker.commerce.productName(),
          catId,
          price,
          cost,
          faker.string.alphanumeric(10).toUpperCase(),
          faker.number.int({ min: 0, max: 500 }),
        ],
      );
      productIds.push(res.rows[0].id);
    }
    console.log(`  ✓ 80 products`);

    // ── Customers (600) ──────────────────────────────────────────────────
    const states = [
      "CA",
      "TX",
      "NY",
      "FL",
      "IL",
      "PA",
      "OH",
      "GA",
      "NC",
      "MI",
      "WA",
      "AZ",
      "MA",
      "TN",
      "IN",
      "MD",
      "MO",
      "WI",
      "MN",
      "CO",
    ];
    const segments = ["B2C", "B2C", "B2C", "B2B", "VIP"] as const;
    const customerIds: number[] = [];

    for (let i = 0; i < 600; i++) {
      const res = await client.query(
        `INSERT INTO customers (name, email, city, state, segment)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [
          faker.person.fullName(),
          faker.internet.email().toLowerCase(),
          faker.location.city(),
          faker.helpers.arrayElement(states),
          faker.helpers.arrayElement(segments),
        ],
      );
      customerIds.push(res.rows[0].id);
    }
    console.log(`  ✓ 600 customers`);

    // ── Orders + items (10 500) ──────────────────────────────────────────
    const statuses = [
      "pending",
      "processing",
      "shipped",
      "delivered",
      "delivered",
      "delivered",
      "cancelled",
    ] as const;

    const now = new Date();
    const yearAgo = new Date(
      now.getFullYear() - 1,
      now.getMonth(),
      now.getDate(),
    );

    const reviewCandidates: {
      orderId: number;
      customerId: number;
      productId: number;
    }[] = [];

    let orderCount = 0;
    const TOTAL = 10_500;
    const BATCH_SIZE = 500;

    for (let batchStart = 0; batchStart < TOTAL; batchStart += BATCH_SIZE) {
      const batchEnd = Math.min(batchStart + BATCH_SIZE, TOTAL);
      const batchLen = batchEnd - batchStart;

      // Build batch of orders
      const orderValues: string[] = [];
      const orderParams: unknown[] = [];
      const orderItems: {
        orderIdx: number;
        productId: number;
        quantity: number;
        unitPrice: number;
        status: string;
        customerId: number;
      }[] = [];

      for (let i = 0; i < batchLen; i++) {
        const customerId = faker.helpers.arrayElement(customerIds);
        const status = faker.helpers.arrayElement(statuses);
        const createdAt = faker.date.between({ from: yearAgo, to: now });

        const itemCount = faker.number.int({ min: 1, max: 4 });
        const items = Array.from({ length: itemCount }, () => ({
          productId: faker.helpers.arrayElement(productIds),
          quantity: faker.number.int({ min: 1, max: 5 }),
          unitPrice: parseFloat(faker.commerce.price({ min: 5, max: 400 })),
        }));

        const total = items.reduce(
          (sum, it) => sum + it.unitPrice * it.quantity,
          0,
        );

        const offset = i * 4;
        orderValues.push(
          `($${offset + 1},$${offset + 2},$${offset + 3},$${offset + 4})`,
        );
        orderParams.push(customerId, status, total.toFixed(2), createdAt);

        for (const it of items) {
          orderItems.push({
            orderIdx: i,
            productId: it.productId,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            status,
            customerId,
          });
        }
      }

      // Batch insert orders
      const orderRes = await client.query(
        `INSERT INTO orders (customer_id, status, total, created_at)
         VALUES ${orderValues.join(",")} RETURNING id`,
        orderParams,
      );
      const orderIds = orderRes.rows.map((r: { id: number }) => r.id);

      // Batch insert order_items
      const itemValues: string[] = [];
      const itemParams: unknown[] = [];
      let paramIdx = 0;

      for (const item of orderItems) {
        const orderId = orderIds[item.orderIdx];
        if (orderId === undefined) {
          throw new Error("Seed generation produced an invalid order mapping");
        }
        itemValues.push(
          `($${paramIdx + 1},$${paramIdx + 2},$${paramIdx + 3},$${paramIdx + 4})`,
        );
        itemParams.push(orderId, item.productId, item.quantity, item.unitPrice);
        paramIdx += 4;

        if (item.status === "delivered" && Math.random() < 0.4) {
          reviewCandidates.push({
            orderId,
            customerId: item.customerId,
            productId: item.productId,
          });
        }
      }

      if (itemValues.length > 0) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, quantity, unit_price)
           VALUES ${itemValues.join(",")}`,
          itemParams,
        );
      }

      orderCount += batchLen;
      process.stdout.write(`\r  ✓ ${orderCount}/${TOTAL} orders...`);
    }
    console.log(`\r  ✓ ${orderCount} orders + order_items`);

    // ── Reviews ──────────────────────────────────────────────────────────
    // one review per customer+product pair max
    const seen = new Set<string>();
    let reviewCount = 0;

    for (const r of reviewCandidates) {
      const key = `${r.customerId}-${r.productId}`;
      if (seen.has(key)) continue;
      seen.add(key);

      await client.query(
        `INSERT INTO reviews (customer_id, product_id, order_id, rating, body)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          r.customerId,
          r.productId,
          r.orderId,
          faker.number.int({ min: 1, max: 5 }),
          Math.random() > 0.3 ? faker.lorem.sentences(2) : null,
        ],
      );
      reviewCount++;
    }
    console.log(`  ✓ ${reviewCount} reviews`);

    // Clean up any leftover app tables that don't belong in the demo DB
    await client.query(`DROP TABLE IF EXISTS widgets, dashboards CASCADE;`);
    console.log(`  ✓ cleaned up stale app tables from demo DB`);

    await client.query("COMMIT");
    console.log(" Seed complete!");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(" Seed failed:", err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
