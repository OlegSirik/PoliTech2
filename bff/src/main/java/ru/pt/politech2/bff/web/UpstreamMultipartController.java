package ru.pt.politech2.bff.web;

import jakarta.servlet.http.HttpSession;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/bff/upstream")
public class UpstreamMultipartController {

    private final UpstreamProxy proxy;

    public UpstreamMultipartController(UpstreamProxy proxy) {
        this.proxy = proxy;
    }

    @PostMapping(value = "/admin/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<String> uploadAdminFile(HttpSession session, @RequestPart("file") MultipartFile file) {
        return proxy.forwardMultipart(session, "POST", "admin/files", null, "file", file);
    }
}
