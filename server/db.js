import { MongoClient } from "mongodb";
let connection;
export async function collection(c) {
  if (!connection) {
    const client = new MongoClient(c.uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    connection = client.connect().catch((e) => {
      connection = undefined;
      throw e;
    });
  }
  return (await connection).db(c.db).collection("workspaces");
}
