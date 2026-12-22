export class DomainError extends Error {
  readonly code: string;
  readonly status: 400 | 401 | 403 | 404 | 409 | 429;
  readonly messageTh: string;
  readonly messageEn: string;

  constructor(params: {
    code: string;
    status: 400 | 401 | 403 | 404 | 409 | 429;
    messageTh: string;
    messageEn: string;
  }) {
    super(params.messageEn);
    this.name = new.target.name;
    this.code = params.code;
    this.status = params.status;
    this.messageTh = params.messageTh;
    this.messageEn = params.messageEn;
  }

  localized(locale: "th" | "en"): string {
    return locale === "th" ? this.messageTh : this.messageEn;
  }
}

export class ValidationError extends DomainError {
  constructor(messageTh: string, messageEn: string, code = "VALIDATION_ERROR") {
    super({ code, status: 400, messageTh, messageEn });
  }
}

export class UnauthorizedError extends DomainError {
  constructor(
    messageTh = "กรุณาเข้าสู่ระบบก่อนดำเนินการ",
    messageEn = "Authentication required",
    code = "UNAUTHORIZED"
  ) {
    super({ code, status: 401, messageTh, messageEn });
  }
}

export class ForbiddenError extends DomainError {
  constructor(
    messageTh = "คุณไม่มีสิทธิ์ดำเนินการในงานนี้",
    messageEn = "You do not have permission for this event",
    code = "FORBIDDEN"
  ) {
    super({ code, status: 403, messageTh, messageEn });
  }
}

export class NotFoundError extends DomainError {
  constructor(messageTh: string, messageEn: string, code = "NOT_FOUND") {
    super({ code, status: 404, messageTh, messageEn });
  }
}

export class ConflictError extends DomainError {
  constructor(messageTh: string, messageEn: string, code = "CONFLICT") {
    super({ code, status: 409, messageTh, messageEn });
  }
}

export class TooManyAttemptsError extends DomainError {
  constructor() {
    super({
      code: "TOO_MANY_ATTEMPTS",
      status: 429,
      messageTh: "ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาทีแล้วลองใหม่",
      messageEn: "Too many attempts. Wait 10 minutes and try again."
    });
  }
}
