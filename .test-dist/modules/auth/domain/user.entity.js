"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserEntity = void 0;
class UserEntity {
    constructor(id, name, lastname, email, phone, address, role, branch, status, createdDate, updatedDate) {
        this.id = id;
        this.name = name;
        this.lastname = lastname;
        this.email = email;
        this.phone = phone;
        this.address = address;
        this.role = role;
        this.branch = branch;
        this.status = status;
        this.createdDate = createdDate;
        this.updatedDate = updatedDate;
    }
    activate() {
        this.status = 'ACTIVE';
    }
    block() {
        this.status = 'BLOCKED';
    }
}
exports.UserEntity = UserEntity;
