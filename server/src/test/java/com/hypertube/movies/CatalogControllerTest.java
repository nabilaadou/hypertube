package com.hypertube.movies;

import com.hypertube.movies.tmdb.TmdbClient;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CatalogControllerTest {
    private final TmdbClient client = mock(TmdbClient.class);
    private final CatalogController catalog = new CatalogController(client);
    private final JsonMapper mapper = new JsonMapper();

    @Test
    void mapsPopularShowsAndSearchResults() {
        var response = mapper.readTree("""
                {"page":1,"total_pages":2,"results":[
                  {"id":11,"name":"A show","first_air_date":"2020-01-01","poster_path":"/show.jpg"}
                ]}
                """);
        when(client.catalog("/{type}/popular?page={page}", "tv", 1)).thenReturn(response);
        when(client.catalog("/search/{type}?query={query}&page={page}", "tv", "A show", 1)).thenReturn(response);
        var popular = catalog.browse("tv", "", 1);
        assertThat(popular.results()).hasSize(1);
        assertThat(popular.results().getFirst().title()).isEqualTo("A show");
        assertThat(popular.results().getFirst().posterUrl()).endsWith("/w500/show.jpg");
        assertThat(catalog.browse("tv", " A show ", 1)).isEqualTo(popular);
    }

    @Test
    void mapsShowDetailsAndEpisodes() {
        when(client.catalog("/{type}/{id}?append_to_response=videos,similar", "tv", 11)).thenReturn(mapper.readTree("""
                {"id":11,"name":"A show","overview":"Description","genres":[{"name":"Drama"}],
                 "seasons":[{"season_number":1,"name":"Season 1"}],
                 "videos":{"results":[{"site":"YouTube","type":"Trailer","key":"aQwVQzs9pHk","official":true}]},
                 "similar":{"page":1,"total_pages":1,"results":[{"id":12,"name":"Similar"}]}}
                """));
        when(client.catalog("/tv/{id}/season/{number}", 11, 1)).thenReturn(mapper.readTree("""
                {"episodes":[{"episode_number":1,"name":"Pilot"}]}
                """));
        var details = catalog.details("tv", 11);
        assertThat(details.synopsis()).isEqualTo("Description");
        assertThat(details.trailerId()).isEqualTo("aQwVQzs9pHk");
        assertThat(details.seasons()).containsExactly(new CatalogController.Season(1, "Season 1"));
        assertThat(details.similar().getFirst().title()).isEqualTo("Similar");
        assertThat(catalog.episodes(11, 1)).containsExactly(new CatalogController.Episode(1, "Pilot"));
    }

    @Test
    void rejectsInvalidTypesAndMalformedResponses() {
        assertThatThrownBy(() -> catalog.browse("person", "", 1)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> catalog.browse("movie", "", 501)).isInstanceOf(ResponseStatusException.class);
        when(client.catalog("/{type}/popular?page={page}", "movie", 1)).thenReturn(mapper.readTree("{}"));
        assertThatThrownBy(() -> catalog.browse("movie", "", 1)).isInstanceOf(ResponseStatusException.class);
    }
}
