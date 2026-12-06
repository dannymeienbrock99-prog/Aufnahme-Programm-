import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;

public final class GeneratePluginIcons {
    public static void main(String[] args) throws Exception {
        Path out = Path.of(args.length == 0 ? "streamdeck/com.crazybatto.capture.sdPlugin/Images" : args[0]).toAbsolutePath();
        Files.createDirectories(out);
        Path project = out.getParent().getParent().getParent();
        Path brandPath = project.resolve("assets/brand-logo.png");
        if (!Files.isRegularFile(brandPath)) throw new IllegalStateException("The Team Alpha logo is missing: " + brandPath);
        BufferedImage brand = ImageIO.read(brandPath.toFile());
        if (brand == null) throw new IllegalStateException("The Team Alpha logo could not be decoded.");

        ImageIO.write(resize(brand, 144), "png", out.resolve("plugin.png").toFile());
        ImageIO.write(resize(brand, 144), "png", out.resolve("action.png").toFile());
        ImageIO.write(resize(brand, 144), "png", out.resolve("action-key.png").toFile());
        Files.createDirectories(project.resolve("mobile/assets"));
        ImageIO.write(brand, "png", project.resolve("mobile/assets/brand-logo.png").toFile());
        Path androidIcon = project.resolve("mobile/android-native/res/drawable-nodpi/brand_icon.png");
        Files.createDirectories(androidIcon.getParent());
        ImageIO.write(brand, "png", androidIcon.toFile());
        writeIco(resize(brand, 256), project.resolve("assets/brand.ico"));
    }

    private static BufferedImage resize(BufferedImage source, int size) {
        BufferedImage image = new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = image.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.drawImage(source, 0, 0, size, size, null);
        g.dispose();
        return image;
    }

    private static void writeIco(BufferedImage image, Path target) throws Exception {
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(image, "png", png);
        byte[] bytes = png.toByteArray();
        try (java.io.OutputStream out = Files.newOutputStream(target)) {
            out.write(new byte[] {0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 32, 0});
            writeLittleEndian(out, bytes.length);
            writeLittleEndian(out, 22);
            out.write(bytes);
        }
    }

    private static void writeLittleEndian(java.io.OutputStream out, int value) throws Exception {
        out.write(value & 255);
        out.write((value >>> 8) & 255);
        out.write((value >>> 16) & 255);
        out.write((value >>> 24) & 255);
    }
}
