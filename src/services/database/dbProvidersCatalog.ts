export type DbCategory =
  | "Relational SQL"
  | "NoSQL / Document"
  | "In-Memory / Cache"
  | "Analytical / OLAP"
  | "Vector / AI";

export interface DbTemplateFile {
  relative_path: string;
  content: string;
}

export interface DbProviderSpec {
  id: string;
  name: string;
  category: DbCategory;
  engines: string[];
  bestFor: string;
  freeTier: string;
  ormsAndDrivers: string[];
  connectionFormat: string;
  setupSteps: string[];
  templateFiles: DbTemplateFile[];
}

export const DB_PROVIDERS_CATALOG: DbProviderSpec[] = [
  {
    id: "supabase_postgres",
    name: "Supabase (Managed PostgreSQL + Auth + pgvector)",
    category: "Relational SQL",
    engines: ["PostgreSQL 15+", "pgvector"],
    bestFor: "SaaS MVPs, e-commerce, apps needing Auth, Storage, Row-Level Security, and Postgres.",
    freeTier: "500 MB DB, 50K MAUs, 2 active free projects",
    ormsAndDrivers: ["Drizzle ORM", "Prisma", "@supabase/supabase-js", "SQLAlchemy"],
    connectionFormat: "postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres",
    setupSteps: [
      "Create project at supabase.com -> Settings -> Database -> Connection string (Transaction pooler).",
      "Install driver: npm i @supabase/supabase-js drizzle-orm postgres",
      "Set DATABASE_URL and SUPABASE_URL in .env (never commit .env).",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/.env.example",
        content: "DATABASE_URL=postgresql://postgres:password@localhost:5432/app\nSUPABASE_URL=https://your-project.supabase.co\nSUPABASE_ANON_KEY=your-anon-key\n",
      },
      {
        relative_path: "04_Development/Database/schema.sql",
        content: "-- PostgreSQL / Supabase Starter Schema\nCREATE EXTENSION IF NOT EXISTS pgcrypto;\n\nCREATE TABLE IF NOT EXISTS users (\n  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),\n  email TEXT NOT NULL UNIQUE,\n  full_name TEXT NOT NULL,\n  created_at TIMESTAMPTZ NOT NULL DEFAULT now()\n);\n",
      },
      {
        relative_path: "04_Development/Database/db.ts",
        content: "import { createClient } from '@supabase/supabase-js';\n\nconst supabaseUrl = process.env.SUPABASE_URL!;\nconst supabaseKey = process.env.SUPABASE_ANON_KEY!;\n\nexport const supabase = createClient(supabaseUrl, supabaseKey);\n",
      },
    ],
  },
  {
    id: "neon_postgres",
    name: "Neon Serverless Postgres",
    category: "Relational SQL",
    engines: ["PostgreSQL 16 (Serverless)"],
    bestFor: "Vercel / Next.js serverless apps with database branching and scale-to-zero.",
    freeTier: "0.5 GB storage, 190 compute hours/month, branching",
    ormsAndDrivers: ["@neondatabase/serverless", "Drizzle ORM", "Prisma"],
    connectionFormat: "postgresql://[user]:[password]@[endpoint].neon.tech/neondb?sslmode=require",
    setupSteps: [
      "Create project at neon.tech and copy the pooled connection string.",
      "Install: npm i @neondatabase/serverless drizzle-orm",
      "Connect directly from Vercel Edge or Serverless Functions.",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/.env.example",
        content: "DATABASE_URL=postgresql://user:pass@ep-example.us-east-2.aws.neon.tech/neondb?sslmode=require\n",
      },
      {
        relative_path: "04_Development/Database/neonClient.ts",
        content: "import { neon } from '@neondatabase/serverless';\n\nexport const sql = neon(process.env.DATABASE_URL!);\n\nexport async function checkDbHealth() {\n  const rows = await sql`SELECT NOW() AS server_time`;\n  return rows[0];\n}\n",
      },
    ],
  },
  {
    id: "turso_sqlite",
    name: "SQLite / Turso (libSQL Edge)",
    category: "Relational SQL",
    engines: ["SQLite 3", "libSQL"],
    bestFor: "Desktop apps (Tauri), low-latency edge APIs, and local-first apps.",
    freeTier: "9 GB total storage, 500 DBs on Turso free tier",
    ormsAndDrivers: ["@libsql/client", "Drizzle ORM", "rusqlite", "better-sqlite3"],
    connectionFormat: "libsql://[db]-[org].turso.io (or file:local.db)",
    setupSteps: [
      "For local SQLite: use file:./dev.db; for Turso: run `turso db create my-app`.",
      "Install: npm i @libsql/client",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/.env.example",
        content: "TURSO_DATABASE_URL=file:./local.db\nTURSO_AUTH_TOKEN=\n",
      },
      {
        relative_path: "04_Development/Database/tursoClient.ts",
        content: "import { createClient } from '@libsql/client';\n\nexport const db = createClient({\n  url: process.env.TURSO_DATABASE_URL || 'file:./local.db',\n  authToken: process.env.TURSO_AUTH_TOKEN,\n});\n",
      },
    ],
  },
  {
    id: "mysql_planetscale",
    name: "MySQL / PlanetScale / TiDB Cloud",
    category: "Relational SQL",
    engines: ["MySQL 8.0", "Vitess"],
    bestFor: "High-throughput transactional web apps and legacy PHP/Laravel/Node migrations.",
    freeTier: "TiDB Serverless 5 GB free; local MySQL 8 Docker",
    ormsAndDrivers: ["mysql2", "Prisma", "Drizzle ORM", "SQLAlchemy"],
    connectionFormat: "mysql://[user]:[password]@[host]:3306/[database]",
    setupSteps: [
      "Provision MySQL 8 or TiDB Cloud Serverless cluster.",
      "Install: npm i mysql2",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/mysqlPool.ts",
        content: "import mysql from 'mysql2/promise';\n\nexport const pool = mysql.createPool({\n  uri: process.env.DATABASE_URL,\n  waitForConnections: true,\n  connectionLimit: 10,\n});\n",
      },
    ],
  },
  {
    id: "oracle_adb",
    name: "Oracle Autonomous Database (ATP / ADW)",
    category: "Relational SQL",
    engines: ["Oracle Database 19c/23ai"],
    bestFor: "Enterprise workloads, Oracle APEX, built-in OML & vector search on OCI Always Free.",
    freeTier: "2 Always Free Autonomous DBs (20 GB each)",
    ormsAndDrivers: ["oracledb (Node/Python)", "SQLAlchemy", "OCI CLI"],
    connectionFormat: "(description=(retry_count=20)(address=(protocol=tcps)...)) + Wallet/mTLS",
    setupSteps: [
      "Provision Autonomous DB in OCI Console -> DB Connection -> Download Wallet or enable TLS.",
      "Python: pip install oracledb (Thin mode needs no Instant Client!).",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/oracle_connect.py",
        content: "import os\nimport oracledb\n\nconn = oracledb.connect(\n    user=os.environ['ORA_USER'],\n    password=os.environ['ORA_PASSWORD'],\n    dsn=os.environ['ORA_DSN'],\n)\nwith conn.cursor() as cur:\n    cur.execute('SELECT sysdate FROM dual')\n    print(cur.fetchone())\n",
      },
    ],
  },
  {
    id: "mongodb_atlas",
    name: "MongoDB Atlas (Document NoSQL)",
    category: "NoSQL / Document",
    engines: ["MongoDB 7+"],
    bestFor: "Flexible product catalogs, CMS content, rapid schema iteration, JSON-heavy APIs.",
    freeTier: "M0 Sandbox 512 MB shared cluster free forever",
    ormsAndDrivers: ["mongodb", "Mongoose", "Motor / PyMongo"],
    connectionFormat: "mongodb+srv://[user]:[pass]@[cluster].mongodb.net/[db]?retryWrites=true",
    setupSteps: [
      "Create M0 cluster at cloud.mongodb.com, whitelist IP / Vercel CIDR, copy SRV URI.",
      "Install: npm i mongodb mongoose",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/mongoClient.ts",
        content: "import mongoose from 'mongoose';\n\nexport async function connectMongo() {\n  if (mongoose.connection.readyState >= 1) return;\n  await mongoose.connect(process.env.MONGODB_URI!);\n}\n",
      },
    ],
  },
  {
    id: "aws_dynamodb_rds",
    name: "AWS DynamoDB & Amazon RDS / Aurora",
    category: "NoSQL / Document",
    engines: ["DynamoDB", "Aurora Postgres/MySQL"],
    bestFor: "Single-digit millisecond serverless NoSQL (25 GB Always Free) or managed Aurora SQL on AWS.",
    freeTier: "25 GB DynamoDB + 25 WCU/RCU Always Free forever",
    ormsAndDrivers: ["@aws-sdk/lib-dynamodb", "ElectroDB", "Drizzle / Prisma (RDS)"],
    connectionFormat: "AWS IAM Role / Region + TableName (DynamoDB) or RDS Endpoint URI",
    setupSteps: [
      "Run `aws configure` or attach an IAM Role to Lambda/ECS.",
      "Install: npm i @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/awsDynamoClient.ts",
        content: "import { DynamoDBClient } from '@aws-sdk/client-dynamodb';\nimport { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';\n\nconst client = new DynamoDBClient({ region: process.env.AWS_REGION || 'ap-south-1' });\nexport const ddb = DynamoDBDocumentClient.from(client);\n",
      },
    ],
  },
  {
    id: "firebase_firestore",
    name: "Firebase Firestore (GCP NoSQL)",
    category: "NoSQL / Document",
    engines: ["Cloud Firestore"],
    bestFor: "Realtime web/mobile apps, live dashboards, offline-sync client apps.",
    freeTier: "1 GiB storage, 50K reads/day, 20K writes/day (Spark)",
    ormsAndDrivers: ["firebase", "firebase-admin"],
    connectionFormat: "Service Account JSON or Firebase Web Config",
    setupSteps: [
      "Create Firebase project -> Firestore Database -> Generate Service Account key for backend.",
      "Install: npm i firebase firebase-admin",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/firestoreAdmin.ts",
        content: "import { initializeApp, cert, getApps } from 'firebase-admin/app';\nimport { getFirestore } from 'firebase-admin/firestore';\n\nif (!getApps().length) {\n  initializeApp();\n}\nexport const firestore = getFirestore();\n",
      },
    ],
  },
  {
    id: "upstash_redis",
    name: "Redis / Upstash Serverless Redis",
    category: "In-Memory / Cache",
    engines: ["Redis 7+"],
    bestFor: "API rate limiting, session caching, job queues (BullMQ), and leaderboard counters.",
    freeTier: "Upstash 10K commands/day serverless REST",
    ormsAndDrivers: ["@upstash/redis", "ioredis", "redis-py"],
    connectionFormat: "rediss://default:[pass]@[host]:6379 (or HTTPS REST)",
    setupSteps: [
      "Create Redis database at upstash.com -> copy UPSTASH_REDIS_REST_URL and TOKEN.",
      "Install: npm i @upstash/redis",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/redisClient.ts",
        content: "import { Redis } from '@upstash/redis';\n\nexport const redis = new Redis({\n  url: process.env.UPSTASH_REDIS_REST_URL!,\n  token: process.env.UPSTASH_REDIS_REST_TOKEN!,\n});\n",
      },
    ],
  },
  {
    id: "duckdb_olap",
    name: "DuckDB / Google BigQuery (OLAP Analytics)",
    category: "Analytical / OLAP",
    engines: ["DuckDB", "BigQuery"],
    bestFor: "Fast SQL over Parquet/CSV files, BI pipelines, feature engineering, and data lakes.",
    freeTier: "DuckDB 100% free embedded; BigQuery 1 TB queries/mo free",
    ormsAndDrivers: ["duckdb (Python/Node)", "@google-cloud/bigquery"],
    connectionFormat: "duckdb.connect('analytics.duckdb') or GCP ADC",
    setupSteps: [
      "Python: pip install duckdb polars",
      "Query Parquet or CSV directly with zero ETL overhead.",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/analytics_duckdb.py",
        content: "import duckdb\n\ncon = duckdb.connect('analytics.duckdb')\ndf = con.execute(\"SELECT * FROM read_csv_auto('data.csv') LIMIT 100\").fetchdf()\nprint(df.head())\n",
      },
    ],
  },
  {
    id: "qdrant_vector",
    name: "Qdrant / Pinecone / pgvector (Vector AI DB)",
    category: "Vector / AI",
    engines: ["Qdrant", "Pinecone", "pgvector"],
    bestFor: "RAG semantic search, hybrid vector + metadata filtering, recommendation engines.",
    freeTier: "Qdrant Cloud 1 GB free; Pinecone Starter; Supabase pgvector",
    ormsAndDrivers: ["@qdrant/js-client-rest", "qdrant-client", "@pinecone-database/pinecone"],
    connectionFormat: "https://[cluster].qdrant.io:6333 + API Key",
    setupSteps: [
      "Create cluster on cloud.qdrant.io or run locally: docker run -p 6333:6333 qdrant/qdrant",
      "Install: npm i @qdrant/js-client-rest",
    ],
    templateFiles: [
      {
        relative_path: "04_Development/Database/vectorClient.ts",
        content: "import { QdrantClient } from '@qdrant/js-client-rest';\n\nexport const qdrant = new QdrantClient({\n  url: process.env.QDRANT_URL || 'http://localhost:6333',\n  apiKey: process.env.QDRANT_API_KEY,\n});\n",
      },
    ],
  },
];
