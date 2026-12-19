import { bookmarkSchema, type Bookmark } from "@bookmarks/shared";
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  type DynamoDBDocumentClient,
} from "@aws-sdk/lib-dynamodb";
import { keys } from "./keys.js";

export function bookmarkRepo(doc: DynamoDBDocumentClient, tableName: string) {
  return {
    async put(bookmark: Bookmark): Promise<void> {
      await doc.send(
        new PutCommand({
          TableName: tableName,
          Item: {
            ...keys.bookmark(bookmark.id),
            ...keys.byTag(bookmark.tag, bookmark.createdAt),
            ...bookmark,
          },
        }),
      );
    },
    async get(id: string): Promise<Bookmark | undefined> {
      const out = await doc.send(new GetCommand({ TableName: tableName, Key: keys.bookmark(id) }));
      return out.Item ? bookmarkSchema.parse(out.Item) : undefined;
    },
    /** Newest first, at most `limit`. */
    async listByTag(tag: string, limit = 50): Promise<Bookmark[]> {
      const out = await doc.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: "GSI1",
          KeyConditionExpression: "GSI1PK = :pk",
          ExpressionAttributeValues: { ":pk": keys.byTag(tag, "").GSI1PK },
          ScanIndexForward: false,
          Limit: limit,
        }),
      );
      return (out.Items ?? []).map((item) => bookmarkSchema.parse(item));
    },
  };
}

export type BookmarkRepo = ReturnType<typeof bookmarkRepo>;
