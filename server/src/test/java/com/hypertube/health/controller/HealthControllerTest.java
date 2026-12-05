package com.hypertube.health.controller;

import com.hypertube.health.HealthController;
import com.hypertube.auth.security.SecurityConfiguration;
import com.hypertube.auth.security.AuthCookies;
import com.hypertube.auth.service.TokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(HealthController.class)
@Import({SecurityConfiguration.class, AuthCookies.class})
class HealthControllerTest {

    @MockitoBean
    private TokenService sessions;

    @Autowired
    private MockMvc mockMvc;

    @Test
    void reportsThatTheApiIsUp() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }
}
