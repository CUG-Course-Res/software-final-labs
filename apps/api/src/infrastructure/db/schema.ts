import {
  date,
  doublePrecision,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const devices = pgTable("devices", {
  productNo: text("product_no").primaryKey(),
  productName: text("product_name"),
  manufacturer: text("manufacturer"),
  model: text("model"),
  origin: text("origin"),
  productionDate: date("production_date", { mode: "date" }),
  inspectionAt: timestamp("inspection_at", {
    withTimezone: true,
    mode: "date",
  }).notNull(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
    mode: "date",
  }).notNull(),
  result: text("result", {
    enum: ["qualified", "unqualified"],
  }).notNull(),
});

export const testDetails = pgTable(
  "test_details",
  {
    productNo: text("product_no")
      .notNull()
      .references(() => devices.productNo, { onDelete: "cascade" }),
    itemCode: text("item_code").notNull(),
    grade: text("grade").notNull(),
    targetPoint: doublePrecision("target_point").notNull(),
    lowerBound: doublePrecision("lower_bound").notNull(),
    upperBound: doublePrecision("upper_bound").notNull(),
    measuredValue: doublePrecision("measured_value").notNull(),
    result: text("result", {
      enum: ["qualified", "unqualified"],
    }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.productNo, table.itemCode],
    }),
  ],
);

export const schema = {
  devices,
  testDetails,
};
