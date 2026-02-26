import { OrderPort } from "../ports/order.port";

export class OrderService{
    constructor(private readonly orderRepository: OrderPort ){}
}