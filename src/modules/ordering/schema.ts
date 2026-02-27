import { z } from "zod";

const orderStatusSchema = z.enum(["PENDING", "COMPLETED", "CANCELLED"]);
const orderBranchSchema = z.enum([
  "ALL",
  "NORTH",
  "SOUTH",
  "EAST",
  "WEST",
  "CENTRAL",
]);

export const createOrderRequestSchema = z.object({
  customerId: z.string().trim().min(1),
  customerName: z.string().trim().min(1),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        quantity: z.number().int().positive(),
        price: z.number().positive(),
      }),
    )
    .min(1),
  employeeBranch: orderBranchSchema.optional(),
  assignedEmployeeId: z.string().trim().min(1).optional(),
});

export const getOrdersQuerySchema = z.object({
  status: orderStatusSchema.optional(),
  employeeBranch: orderBranchSchema.optional(),
  customerId: z.string().trim().min(1).optional(),
  employeeId: z.string().trim().min(1).optional(),
});

export const updateOrderRequestSchema = z
  .object({
    customerName: z.string().trim().min(1).optional(),
    items: z
      .array(
        z.object({
          productId: z.string().trim().min(1),
          quantity: z.number().int().positive(),
          price: z.number().positive(),
        })
      )
      .min(1)
      .optional(),
    employeeBranch: orderBranchSchema.optional(),
    assignedEmployeeId: z.string().trim().min(1).optional(),
    status: orderStatusSchema.optional(),
  })
  .refine(
    (v) =>
      v.customerName !== undefined ||
      v.items !== undefined ||
      v.employeeBranch !== undefined ||
      v.assignedEmployeeId !== undefined ||
      v.status !== undefined,
    { message: 'At least one field is required' }
  );

export const orderIdParamSchema = z.object({
  id: z.string().trim().min(1),
});




