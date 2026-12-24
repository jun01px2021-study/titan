// The signer against the example of the AWS documentation (Signature Version 4,
// "GET Bucket Lifecycle" and "GET Object List": public example keys).
import { describe, expect, test } from "bun:test";

import { encodeQuery, signV4 } from "./sigv4";

const EMPTY_SHA =
	"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const example = {
	accessKeyId: "AKIAIOSFODNN7EXAMPLE",
	amzDate: "20130524T000000Z",
	headers: {
		host: "examplebucket.s3.amazonaws.com",
		"x-amz-content-sha256": EMPTY_SHA,
		"x-amz-date": "20130524T000000Z",
	},
	method: "GET",
	path: "/",
	payloadHash: EMPTY_SHA,
	region: "us-east-1",
	secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
};
const signatureOf = (header: string) => header.split("Signature=")[1];

describe("signV4", () => {
	test("a query name without a value", () => {
		expect(signatureOf(signV4({ ...example, query: { lifecycle: "" } }))).toBe(
			"fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543"
		);
	});

	test("two values, in the order of their names", () => {
		expect(
			signatureOf(
				signV4({ ...example, query: { prefix: "J", "max-keys": "2" } })
			)
		).toBe("34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7");
	});
});

test("encodeQuery sorts and escapes", () => {
	expect(encodeQuery()).toBe("");
	expect(encodeQuery({ uploadId: "a/b+c=", partNumber: "2" })).toBe(
		"partNumber=2&uploadId=a%2Fb%2Bc%3D"
	);
});
