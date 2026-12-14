import { HttpResourceRequest, HttpClientCommonOptions } from "@angular/common/http";

type ApiGetRequest = Omit<HttpResourceRequest, 'method' | 'body'>;

type ApiMutationOptions = Pick<HttpClientCommonOptions, 'headers' | 'params' | 'context'>;

export type { ApiMutationOptions, ApiGetRequest };