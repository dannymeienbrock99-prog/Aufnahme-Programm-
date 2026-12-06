import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.GradientPaint;
import java.awt.RenderingHints;
import java.awt.geom.Path2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;

public final class GeneratePluginIcons {
    private static final Color GOLD = new Color(216, 177, 95);
    private static final Color PALE_GOLD = new Color(244, 220, 157);

    public static void main(String[] args) throws Exception {
        Path out = Path.of(args.length == 0 ? "streamdeck/com.crazybatto.capture.sdPlugin/Images" : args[0]);
        Files.createDirectories(out);
        ImageIO.write(draw("plugin"), "png", out.resolve("plugin.png").toFile());
        ImageIO.write(draw("action"), "png", out.resolve("action.png").toFile());
        ImageIO.write(draw("key"), "png", out.resolve("action-key.png").toFile());
        BufferedImage brand = draw("plugin", 512);
        Path project = out.getParent().getParent().getParent();
        Files.createDirectories(project.resolve("assets"));
        Files.createDirectories(project.resolve("mobile/assets"));
        ImageIO.write(brand, "png", project.resolve("assets/brand-logo.png").toFile());
        ImageIO.write(brand, "png", project.resolve("mobile/assets/brand-logo.png").toFile());
        writeIco(draw("plugin", 256), project.resolve("assets/brand.ico"));
    }

    private static BufferedImage draw(String variant) {
        return draw(variant, 144);
    }

    private static BufferedImage draw(String variant, int size) {
        BufferedImage image = new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB);
        var g = image.createGraphics();
        g.scale(size / 144.0, size / 144.0);
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setPaint(new GradientPaint(12, 8, new Color(36, 31, 21), 132, 138, new Color(7, 9, 12)));
        g.fillRoundRect(4, 4, 136, 136, 26, 26);
        g.setStroke(new BasicStroke(3f));
        g.setColor(new Color(216, 177, 95, 155));
        g.drawRoundRect(5, 5, 133, 133, 24, 24);

        if ("key".equals(variant)) {
            g.setStroke(new BasicStroke(8f, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            g.setColor(new Color(226, 190, 105));
            g.drawRoundRect(24, 24, 96, 96, 18, 18);
            g.setFont(new Font("SansSerif", Font.BOLD, 30));
            g.setColor(PALE_GOLD);
            centered(g, "CB", 88);
            g.setFont(new Font("SansSerif", Font.BOLD, 12));
            g.setColor(GOLD);
            centered(g, "CAPTURE", 108);
        } else {
            g.setStroke(new BasicStroke("plugin".equals(variant) ? 8f : 10f, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            g.setColor(PALE_GOLD);
            Path2D coil = new Path2D.Float();
            coil.moveTo(81, 28);
            coil.curveTo(47, 15, 26, 43, 35, 67);
            coil.curveTo(43, 88, 85, 88, 96, 105);
            coil.curveTo(111, 130, 73, 135, 62, 115);
            coil.curveTo(53, 98, 70, 83, 91, 82);
            coil.curveTo(117, 81, 128, 57, 110, 40);
            g.draw(coil);
            g.setColor(GOLD);
            g.setStroke(new BasicStroke(4f, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            Path2D crest = new Path2D.Float();
            crest.moveTo(80, 29);
            crest.curveTo(72, 18, 77, 12, 85, 11);
            crest.curveTo(83, 21, 92, 23, 100, 19);
            crest.curveTo(102, 27, 96, 33, 89, 36);
            g.draw(crest);
            g.fillOval(91, 37, 5, 5);
            if ("action".equals(variant)) {
                g.setColor(new Color(194, 54, 60));
                g.fillOval(99, 99, 25, 25);
                g.setFont(new Font("SansSerif", Font.BOLD, 11));
                g.setColor(Color.WHITE);
                centered(g, "REC", 116);
            } else {
                g.setFont(new Font("Serif", Font.BOLD, 19));
                g.setColor(PALE_GOLD);
                centered(g, "TEAM ALPHA", 125);
            }
        }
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

    private static void centered(java.awt.Graphics2D g, String value, int y) {
        int width = g.getFontMetrics().stringWidth(value);
        g.drawString(value, (144 - width) / 2, y);
    }
}
