import { HttpLink, InMemoryCacheConfig } from "@apollo/client";
import { GRAPHQL_TYPENAMES } from "./constants/graphql.constant";

const DEV_GRAPHQL_URL = "http://localhost:5050/graphql";
const PROD_INTERNAL_URL = "http://nano-box-backend:5050/graphql";

const resolveGraphqlUri = (): string => {
  const isDev = process.env.NODE_ENV !== "production";

  if (typeof window === "undefined") {
    return isDev ? DEV_GRAPHQL_URL : PROD_INTERNAL_URL;
  }

  return isDev ? DEV_GRAPHQL_URL : "/graphql";
};

export const createHttpLink = (token?: string | null): HttpLink =>
  new HttpLink({
    uri: resolveGraphqlUri(),
    credentials: "include",
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

export const cacheConfig: InMemoryCacheConfig = {
  typePolicies: {
    [GRAPHQL_TYPENAMES.QUERY]: {
      fields: {
        getRoomsByStatus: {
          keyArgs: ["status", "search"],
          merge(_existing, incoming) {
            return incoming;
          },
        },
      },
    },
    [GRAPHQL_TYPENAMES.ROOM]: {
      fields: {
        members: {
          merge(_existing, incoming) {
            return incoming;
          },
        },
        lastMessageId: {
          merge(_existing, incoming) {
            return incoming;
          },
        },
      },
    },
    [GRAPHQL_TYPENAMES.CHAT_PAYLOAD]: {
      fields: {
        reactions: {
          merge(_existing, incoming) {
            return incoming;
          },
        },
      },
    },
    [GRAPHQL_TYPENAMES.REACTION_PAYLOAD]: {
      keyFields: false,
    },
  },
};