package com.hypertube.movies;

import tools.jackson.databind.JsonNode;
import com.hypertube.movies.tmdb.TmdbClient;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/catalog")
public class CatalogController {
    private final TmdbClient tmdb;

    CatalogController(TmdbClient tmdb) {
        this.tmdb = tmdb;
    }

    private String type(String type) {
        if (!type.equals("movie") && !type.equals("tv")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown catalog type.");
        }
        return type;
    }

    private int id(int id) {
        if (id < 1) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "ID must be positive.");
        return id;
    }

    private int page(int page) {
        if (page < 1 || page > 500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid page.");
        return page;
    }

    private String image(JsonNode node, String size) {
        return node.isTextual() && !node.asText().isBlank()
                ? "https://image.tmdb.org/t/p/" + size + node.asText() : null;
    }

    private Summary summary(JsonNode node, String type) {
        return new Summary(node.path("id").asInt(), type,
                node.path(type.equals("movie") ? "title" : "name").asText(),
                image(node.path("poster_path"), "w500"),
                node.path(type.equals("movie") ? "release_date" : "first_air_date").asText(""));
    }

    private Page pageResult(JsonNode response, String type) {
        if (!response.path("results").isArray() || !response.path("page").isNumber()
                || !response.path("total_pages").isNumber()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Invalid catalog response.");
        }
        List<Summary> results = new ArrayList<>();
        for (JsonNode item : response.path("results")) {
            Summary summary = summary(item, type);
            if (summary.id() > 0 && !summary.title().isBlank()) results.add(summary);
        }
        return new Page(response.path("page").asInt(1), Math.min(500, response.path("total_pages").asInt()), results);
    }

    @GetMapping("/{type}")
    Page browse(@PathVariable String type, @RequestParam(defaultValue = "") String q,
                @RequestParam(defaultValue = "1") int page) {
        type = type(type);
        page(page);
        String query = q.strip();
        JsonNode response = query.isEmpty()
                ? tmdb.catalog("/{type}/popular?page={page}", type, page)
                : tmdb.catalog("/search/{type}?query={query}&page={page}", type, query, page);
        return pageResult(response, type);
    }

    @GetMapping("/{type}/{id}")
    Details details(@PathVariable String type, @PathVariable int id) {
        type = type(type);
        id(id);
        JsonNode data = tmdb.catalog("/{type}/{id}?append_to_response=videos,similar", type, id);
        if (data.path("id").asInt() != id) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Invalid catalog response.");
        }
        List<String> genres = new ArrayList<>();
        data.path("genres").forEach(genre -> genres.add(genre.path("name").asText()));
        List<Season> seasons = new ArrayList<>();
        data.path("seasons").forEach(season -> {
            int number = season.path("season_number").asInt(-1);
            if (number >= 0) seasons.add(new Season(number, season.path("name").asText("Season " + number)));
        });
        String trailer = null;
        for (JsonNode video : data.path("videos").path("results")) {
            if ("YouTube".equals(video.path("site").asText()) && "Trailer".equals(video.path("type").asText())
                    && video.path("key").isTextual() && video.path("key").asText().matches("[A-Za-z0-9_-]{11}")) {
                trailer = video.path("key").asText();
                if (video.path("official").asBoolean()) break;
            }
        }
        return new Details(summary(data, type), data.path("overview").asText(""), genres,
                image(data.path("backdrop_path"), "w1280"), trailer, seasons,
                data.path("similar").path("results").isArray() ? pageResult(data.path("similar"), type).results() : List.of());
    }

    @GetMapping("/tv/{id}/seasons/{number}")
    List<Episode> episodes(@PathVariable int id, @PathVariable int number) {
        id(id);
        if (number < 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid season.");
        JsonNode data = tmdb.catalog("/tv/{id}/season/{number}", id, number);
        if (!data.path("episodes").isArray()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Invalid episode response.");
        }
        List<Episode> episodes = new ArrayList<>();
        data.path("episodes").forEach(episode -> episodes.add(new Episode(
                episode.path("episode_number").asInt(), episode.path("name").asText())));
        return episodes;
    }

    @ExceptionHandler(TmdbClient.Failure.class)
    ProblemDetail failure(TmdbClient.Failure failure) {
        return ProblemDetail.forStatusAndDetail(
                switch (failure.reason()) {
                    case INVALID_RESPONSE -> HttpStatus.BAD_GATEWAY;
                    case MOVIE_NOT_FOUND -> HttpStatus.NOT_FOUND;
                    case UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
                },
                "The catalog is temporarily unavailable.");
    }

    public record Summary(int id, String type, String title, String posterUrl, String releaseDate) {}
    public record Page(int page, int totalPages, List<Summary> results) {}
    public record Season(int number, String name) {}
    public record Episode(int number, String name) {}
    public record Details(Summary title, String synopsis, List<String> genres, String backdropUrl,
                          String trailerId, List<Season> seasons, List<Summary> similar) {}
}
