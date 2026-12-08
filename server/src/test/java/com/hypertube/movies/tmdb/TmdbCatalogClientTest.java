package com.hypertube.movies.tmdb;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TmdbCatalogClientTest {
    @Test
    void readsCatalogJsonAndHandlesMissingTitles() throws Exception {
        var authorization = new AtomicReference<String>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/3/", exchange -> {
            authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
            boolean missing = exchange.getRequestURI().getPath().endsWith("/999");
            byte[] body = (missing ? "{}" : "{\"page\":1,\"total_pages\":1,\"results\":[]}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(missing ? 404 : 200, body.length);
            try (var output = exchange.getResponseBody()) { output.write(body); }
        });
        server.start();
        try {
            var client = new TmdbClient("http://127.0.0.1:" + server.getAddress().getPort() + "/3", "test-token");
            assertThat(client.catalog("/{type}/popular?page={page}", "movie", 1).path("results").isArray()).isTrue();
            assertThat(authorization.get()).isEqualTo("Bearer test-token");
            assertThatThrownBy(() -> client.catalog("/{type}/{id}", "tv", 999))
                    .isInstanceOf(TmdbClient.Failure.class)
                    .extracting(failure -> ((TmdbClient.Failure) failure).reason())
                    .isEqualTo(TmdbClient.Reason.MOVIE_NOT_FOUND);
        } finally {
            server.stop(0);
        }
    }
}
