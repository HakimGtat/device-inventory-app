package inventory;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Runs before every request. Anything that is not a plain read must carry the right key. */
@Component
public class ApiKeyFilter extends OncePerRequestFilter {

    private final byte[] key;

    public ApiKeyFilter(@Value("${inventory.api-key}") String key) {
        if (key.length() < 16) {
            throw new IllegalArgumentException("INVENTORY_API_KEY must be at least 16 characters");
        }
        this.key = key.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        boolean reads = request.getMethod().equals("GET") || request.getMethod().equals("HEAD");
        String sent = request.getHeader("X-Api-Key");
        // isEqual takes the same time for any wrong key, so timing gives no hints.
        if (reads || (sent != null && MessageDigest.isEqual(key, sent.getBytes(StandardCharsets.UTF_8)))) {
            chain.doFilter(request, response);
        } else {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Missing or wrong X-Api-Key");
        }
    }
}
