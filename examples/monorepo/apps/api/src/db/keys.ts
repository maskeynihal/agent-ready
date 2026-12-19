// The only place key strings are built.
export const keys = {
  bookmark: (id: string) => ({ PK: `BOOKMARK#${id}`, SK: "META" }),
  byTag: (tag: string, createdAt: string) => ({
    GSI1PK: `TAG#${tag}`,
    GSI1SK: `CREATED#${createdAt}`,
  }),
};
