package ru.pt.politech2.bff.api;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriComponentsBuilder;
import ru.pt.politech2.bff.config.PoliTech2Properties;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class PoliTechApiClient {

    private final RestClient restClient;
    private final String baseUrl;

    public PoliTechApiClient(RestClient.Builder restClientBuilder, PoliTech2Properties properties) {
        this.baseUrl = trimTrailingSlash(properties.getApiUrl());
        this.restClient = restClientBuilder.baseUrl(this.baseUrl).build();
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public UpstreamResponse login(String tenantCode, String userLogin, String password, String clientId) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("userLogin", userLogin);
        body.put("password", password);
        if (clientId != null && !clientId.isBlank()) {
            body.put("clientId", clientId);
        }
        return exchange(
                restClient.post()
                        .uri("/api/v1/{tenant}/auth/login", tenantCode)
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.APPLICATION_JSON)
                        .body(body));
    }

    public UpstreamResponse authorized(
            String method,
            String tenantCode,
            String accessToken,
            String tokenType,
            String accountId,
            String pathAfterTenant,
            String rawQuery,
            String jsonBody) {
        return authorized(method, tenantCode, accessToken, tokenType, accountId, pathAfterTenant, rawQuery, jsonBody, null);
    }

    public UpstreamResponse authorized(
            String method,
            String tenantCode,
            String accessToken,
            String tokenType,
            String accountId,
            String pathAfterTenant,
            String rawQuery,
            String jsonBody,
            String ifMatch) {
        String auth = (tokenType == null || tokenType.isBlank() ? "Bearer" : tokenType) + " " + accessToken;
        URI uri = UriComponentsBuilder.fromUriString(baseUrl)
                .path("/api/v1/{tenant}/")
                .path(pathAfterTenant)
                .buildAndExpand(tenantCode)
                .encode()
                .toUri();
        if (rawQuery != null && !rawQuery.isBlank()) {
            uri = URI.create(uri.toASCIIString() + "?" + rawQuery);
        }

        RestClient.RequestBodySpec spec = restClient.method(HttpMethod.valueOf(method))
                .uri(uri)
                .accept(MediaType.APPLICATION_JSON)
                .header("Authorization", auth);
        if (accountId != null && !accountId.isBlank()) {
            spec = spec.header("X-Account-Id", accountId);
        }
        if (ifMatch != null && !ifMatch.isBlank()) {
            spec = spec.header(HttpHeaders.IF_MATCH, ifMatch);
        }
        RestClient.RequestHeadersSpec<?> ready = spec;
        if (jsonBody != null) {
            ready = spec.contentType(MediaType.APPLICATION_JSON).body(jsonBody);
        }
        return exchange(ready);
    }

    public UpstreamResponse authorizedMultipart(
            String method,
            String tenantCode,
            String accessToken,
            String tokenType,
            String accountId,
            String pathAfterTenant,
            String rawQuery,
            String partName,
            MultipartFile file) {
        String auth = (tokenType == null || tokenType.isBlank() ? "Bearer" : tokenType) + " " + accessToken;
        URI uri = UriComponentsBuilder.fromUriString(baseUrl)
                .path("/api/v1/{tenant}/")
                .path(pathAfterTenant)
                .buildAndExpand(tenantCode)
                .encode()
                .toUri();
        if (rawQuery != null && !rawQuery.isBlank()) {
            uri = URI.create(uri.toASCIIString() + "?" + rawQuery);
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception ex) {
            throw new IllegalStateException("Cannot read multipart file", ex);
        }
        String filename = file.getOriginalFilename() == null || file.getOriginalFilename().isBlank()
                ? "upload.bin"
                : file.getOriginalFilename();
        ByteArrayResource resource = new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {
                return filename;
            }
        };
        MediaType partType = file.getContentType() == null || file.getContentType().isBlank()
                ? MediaType.APPLICATION_OCTET_STREAM
                : MediaType.parseMediaType(file.getContentType());
        HttpHeaders partHeaders = new HttpHeaders();
        partHeaders.setContentType(partType);
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add(partName, new HttpEntity<>(resource, partHeaders));

        RestClient.RequestBodySpec spec = restClient.method(HttpMethod.valueOf(method))
                .uri(uri)
                .accept(MediaType.APPLICATION_JSON)
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .header("Authorization", auth);
        if (accountId != null && !accountId.isBlank()) {
            spec = spec.header("X-Account-Id", accountId);
        }
        return exchange(spec.body(body));
    }

    public UpstreamBinary authorizedBinary(
            String method,
            String tenantCode,
            String accessToken,
            String tokenType,
            String accountId,
            String pathAfterTenant,
            String rawQuery) {
        String auth = (tokenType == null || tokenType.isBlank() ? "Bearer" : tokenType) + " " + accessToken;
        URI uri = UriComponentsBuilder.fromUriString(baseUrl)
                .path("/api/v1/{tenant}/")
                .path(pathAfterTenant)
                .buildAndExpand(tenantCode)
                .encode()
                .toUri();
        if (rawQuery != null && !rawQuery.isBlank()) {
            uri = URI.create(uri.toASCIIString() + "?" + rawQuery);
        }
        RestClient.RequestBodySpec spec = restClient.method(HttpMethod.valueOf(method))
                .uri(uri)
                .accept(MediaType.ALL)
                .header("Authorization", auth);
        if (accountId != null && !accountId.isBlank()) {
            spec = spec.header("X-Account-Id", accountId);
        }
        try {
            ResponseEntity<byte[]> entity = spec.retrieve().toEntity(byte[].class);
            return new UpstreamBinary(
                    entity.getStatusCode().value(),
                    entity.getBody(),
                    entity.getHeaders().getContentType(),
                    true,
                    entity.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION));
        } catch (RestClientResponseException ex) {
            String disposition = ex.getResponseHeaders() == null
                    ? null
                    : ex.getResponseHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION);
            return new UpstreamBinary(
                    ex.getStatusCode().value(),
                    ex.getResponseBodyAsByteArray(),
                    MediaType.APPLICATION_JSON,
                    false,
                    disposition);
        }
    }

    private UpstreamResponse exchange(RestClient.RequestHeadersSpec<?> spec) {
        try {
            ResponseEntity<String> entity = spec.retrieve().toEntity(String.class);
            return new UpstreamResponse(entity.getStatusCode().value(), entity.getBody(), true, etag(entity));
        } catch (RestClientResponseException ex) {
            String etag = ex.getResponseHeaders() == null ? null : ex.getResponseHeaders().getFirst(HttpHeaders.ETAG);
            return new UpstreamResponse(ex.getStatusCode().value(), ex.getResponseBodyAsString(), false, etag);
        }
    }

    private static String etag(ResponseEntity<?> entity) {
        return entity.getHeaders().getFirst(HttpHeaders.ETAG);
    }

    private static String trimTrailingSlash(String url) {
        if (url == null || url.isBlank()) {
            return "http://localhost:8080";
        }
        return url.replaceAll("/+$", "");
    }

    public record UpstreamResponse(int status, String body, boolean success, String etag) {
        public UpstreamResponse(int status, String body, boolean success) {
            this(status, body, success, null);
        }
    }

    public record UpstreamBinary(
            int status, byte[] body, MediaType contentType, boolean success, String contentDisposition) {
        public UpstreamBinary(int status, byte[] body, MediaType contentType, boolean success) {
            this(status, body, contentType, success, null);
        }
    }
}
