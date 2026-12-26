import { Prisma } from "@prisma/client";
export type MoneyLike = Prisma.Decimal | string | number;
export const sumMoney = (values: MoneyLike[]) => values.reduce<Prisma.Decimal>((sum, value) => sum.plus(value), new Prisma.Decimal(0));
export const payable = (cost: MoneyLike, payments: MoneyLike[]) => new Prisma.Decimal(cost).minus(sumMoney(payments));
export const accountBalance = (opening: MoneyLike, entries: { direction: "IN" | "OUT"; amount: MoneyLike }[]) => entries.reduce((balance, entry) => entry.direction === "IN" ? balance.plus(entry.amount) : balance.minus(entry.amount), new Prisma.Decimal(opening));
