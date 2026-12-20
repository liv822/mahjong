import {sqliteTable,integer,text,index} from 'drizzle-orm/sqlite-core';
export const rooms=sqliteTable("rooms",{
  id:text("id").primaryKey(),rev:integer("rev").notNull(),state:text("state").notNull(),expires:integer("expires").notNull()
},t=>[index("expiry_idx").on(t.expires)]);
