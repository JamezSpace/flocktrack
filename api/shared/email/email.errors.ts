class InvalidEmail extends Error {}

class EmailRejected extends Error {
    readonly statusCode: number;

    constructor(statusCode: number) {
        super("The email provider rejected the request.");
        this.statusCode = statusCode;
    }
}

// a timeout or invalid response can occur after the provider accepted the email.
class EmailUnavailable extends Error {}

export { InvalidEmail, EmailRejected, EmailUnavailable };
